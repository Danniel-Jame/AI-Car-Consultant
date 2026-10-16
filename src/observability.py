"""Observability: structured JSON logging and Sentry error monitoring.

``configure_logging`` swaps the root logger formatter to emit one-line JSON per
record, including ``request_id``, ``session_id``, ``user_id`` (when available in
ContextVar). ``init_sentry`` wires up Sentry when ``SENTRY_DSN`` is set, with a
``before_send`` scrubber that keeps request bodies, cookies and auth headers out.

This is the lightweight precursor to OpenTelemetry: it gives us
machine-parseable logs that can later be shipped to Loki/Datadog/CloudWatch
without rewriting the call sites.

Usage:
    from src.observability import configure_logging
    configure_logging()  # call once at app startup
"""
from __future__ import annotations

import json
import logging
import sys
import threading
import time
from contextvars import ContextVar
from typing import Any

import sentry_sdk

from src.config import get_settings

# ContextVars are propagated across async boundaries for free
request_id_var: ContextVar[str | None] = ContextVar("request_id", default=None)
session_id_var: ContextVar[str | None] = ContextVar("session_id", default=None)
user_id_var: ContextVar[str | None] = ContextVar("user_id", default=None)

_STANDARD_RECORD_ATTRS = {
    "name", "msg", "args", "levelname", "levelno", "pathname", "filename",
    "module", "exc_info", "exc_text", "stack_info", "lineno", "funcName",
    "created", "msecs", "relativeCreated", "thread", "threadName",
    "processName", "process", "message", "asctime", "taskName",
}


class JsonFormatter(logging.Formatter):
    """Emit one JSON object per log line. Compatible with any log shipper."""

    def format(self, record: logging.LogRecord) -> str:
        # Base payload = all stdlib attrs as scalars
        payload: dict[str, Any] = {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(record.created))
                  + f".{int(record.msecs):03d}Z",
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)

        # Propagate context IDs (cheap; one dict lookup)
        rid = request_id_var.get()
        sid = session_id_var.get()
        uid = user_id_var.get()
        if rid:
            payload["request_id"] = rid
        if sid:
            payload["session_id"] = sid
        if uid:
            payload["user_id"] = uid

        # Carry over any custom extras (e.g. logger.info("...", extra={"duration_ms": 12}))
        for k, v in record.__dict__.items():
            if k not in _STANDARD_RECORD_ATTRS and not k.startswith("_"):
                try:
                    json.dumps(v)
                    payload[k] = v
                except (TypeError, ValueError):
                    payload[k] = repr(v)
        return json.dumps(payload, ensure_ascii=True, separators=(",", ":"))


_configured = False
_configure_lock = threading.Lock()


def _safe_reset(var: ContextVar, token: Any) -> None:
    """Reset a ContextVar token, swallowing LookupError/ValueError.

    LookupError means another layer already consumed our token (token was
    popped by someone else's reset()). ValueError can be raised by some
    custom ContextVar subclasses if the token was never valid for the
    current context. In both cases the safe thing is to log once and move
    on — never let the exception escape, because we don't want a token
    bookkeeping error to mask the original request exception in callers.
    """
    try:
        var.reset(token)
    except (LookupError, ValueError):
        logging.getLogger(__name__).warning(
            "ContextVar token already consumed; possible mis-wrapped middleware",
            exc_info=sys.exc_info(),
        )


def configure_logging(level: int = logging.INFO) -> None:
    """Install the JSON formatter on the root logger. Idempotent + thread-safe."""
    global _configured
    if _configured:
        return
    # Double-checked locking: cheap fast path without the lock, then re-check
    # under the lock to avoid two concurrent startup threads installing two
    # handlers on the root logger (which would double-emit every log line).
    with _configure_lock:
        if _configured:
            return
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(JsonFormatter())
        root = logging.getLogger()
        # Replace existing handlers so we don't double-emit
        root.handlers = [handler]
        root.setLevel(level)
        _configured = True


class RequestContextMiddleware:
    """Stamps each HTTP request with a ``request_id`` and binds the
    ``session_id`` (from X-Session-Id header) to a ContextVar so every log
    line emitted while handling the request automatically carries correlation
    IDs. ``user_id`` is intentionally left as None here — the auth dependency
    (Depends(require_customer)) has already verified the bearer token; handlers
    that need user correlation should set ``user_id_var`` explicitly after
    that validation so the observability layer never trusts unverified tokens.

    Pure ASGI middleware (not BaseHTTPMiddleware) so it stays at the lowest
    layer and is invoked even when FastAPI routes register their own HTTP
    middleware. Non-HTTP traffic (websocket / lifespan) is gracefully skipped.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        import uuid

        # ASGI headers are a list[tuple[bytes, bytes]] and may contain duplicates.
        # Build a case-insensitive lookup that retains the LAST occurrence of each
        # key — matching the behaviour the prior dict(...) coercion gave us, but
        # without relying on dict() overwriting behaviour.
        raw_headers = scope.get("headers") or []
        headers: dict[bytes, bytes] = {}
        for key, value in raw_headers:
            headers[key.lower()] = value

        rid = headers.get(b"x-request-id")
        rid = rid.decode("utf-8") if rid else f"req_{uuid.uuid4().hex[:16]}"

        # session_id: prefer the last X-Session-Id header sent by the FE.
        sid_header = headers.get(b"x-session-id")
        sid = sid_header.decode("utf-8") if sid_header else None

        # SECURITY: we deliberately do NOT decode the Authorization JWT here.
        # Extracting user_id from the bearer without verifying the signature would
        # let any client forge a log record under another user's identity if the
        # auth dependency were ever bypassed or misconfigured. Auth state belongs
        # in the auth dependency, not the observability layer. If a downstream
        # log line needs user correlation, the handler should set the ContextVar
        # itself after the auth dependency has validated the token.
        uid = None

        # Bind each ContextVar set() inside its own try/finally so an exception
        # while setting the SECOND or THIRD var cannot leak the FIRST var's
        # token for the rest of the asyncio task lifetime. Previously the
        # tokens were collected into a list outside the try, which meant that
        # if `session_id_var.set(sid)` raised (e.g. OOM, a C-level callback
        # while the loop is being torn down), `token_rid` was already bound
        # in the ContextVar but never reached the reset() loop in `finally`.
        token_rid = request_id_var.set(rid)
        try:
            token_sid = session_id_var.set(sid)
            try:
                token_uid = user_id_var.set(uid)
                try:
                    # Early-bind `rid` into the closure (already a local str),
                    # so even if another middleware later overwrites the
                    # ContextVar in a shared thread/task we still emit the
                    # original request's correlation id.
                    async def send_with_header(message, _rid=rid):
                        if message["type"] == "http.response.start":
                            out_headers = list(message.get("headers") or [])
                            out_headers.append((b"x-request-id", _rid.encode("utf-8")))
                            message["headers"] = out_headers
                        await send(message)
                    await self.app(scope, receive, send_with_header)
                finally:
                    _safe_reset(user_id_var, token_uid)
            finally:
                _safe_reset(session_id_var, token_sid)
        finally:
            _safe_reset(request_id_var, token_rid)


def _scrub(event: dict[str, Any], hint: dict[str, Any]) -> dict[str, Any]:
    """Strip private data from a Sentry event before it leaves the process.

    Drops request cookies and body, authentication/cookie headers, and all user
    fields except ``id`` (never email, username, name or IP).
    """
    request = event.get("request")
    if isinstance(request, dict):
        request.pop("cookies", None)
        request.pop("data", None)
        headers = request.get("headers")
        if isinstance(headers, dict):
            for key in list(headers):
                if key.lower() in ("authorization", "cookie", "x-api-key"):
                    del headers[key]
    user = event.get("user")
    if isinstance(user, dict):
        event["user"] = {k: v for k, v in user.items() if k == "id"}
    return event


def init_sentry() -> bool:
    """Initialise Sentry. No-op returning False when no DSN is configured."""
    settings = get_settings()
    if not settings.sentry_dsn:
        return False
    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment=settings.app_env,
        release=settings.app_release or None,
        traces_sample_rate=settings.sentry_traces_sample_rate,
        send_default_pii=False,
        max_request_body_size="never",
        before_send=_scrub,
    )
    return True
