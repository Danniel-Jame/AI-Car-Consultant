"""Structured JSON logging for observability.

Swaps the root logger formatter to emit one-line JSON per record, including
``request_id``, ``session_id``, ``user_id`` (when available in ContextVar).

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

        token_rid = request_id_var.set(rid)
        token_sid = session_id_var.set(sid)
        token_uid = user_id_var.set(uid)
        # Bind every successfully-acquired token into a list so the `finally`
        # below only resets what we actually own. If `session_id_var.set(sid)`
        # (or `user_id_var.set(uid)`) raises — e.g. due to a C-level callback
        # while the asyncio loop is being torn down — we must not try to reset
        # a token that was never returned, or we'll get UnboundLocalError here
        # and leak `token_rid` for the rest of the task lifetime.
        acquired: list[tuple[ContextVar, Any]] = [
            (request_id_var, token_rid),
            (session_id_var, token_sid),
            (user_id_var, token_uid),
        ]
        try:
            # Early-bind `rid` into the closure (already a local str), so even if
            # another middleware later overwrites the ContextVar in a shared
            # thread/task we still emit the original request's correlation id.
            async def send_with_header(message, _rid=rid):
                if message["type"] == "http.response.start":
                    out_headers = list(message.get("headers") or [])
                    out_headers.append((b"x-request-id", _rid.encode("utf-8")))
                    message["headers"] = out_headers
                await send(message)
            await self.app(scope, receive, send_with_header)
        finally:
            # Reset only the tokens we actually own, in reverse order (LIFO so
            # nested set()s by other layers stay consistent). Each reset is
            # guarded individually — a LookupError/ValueError means another
            # middleware consumed our token; log once and move on rather than
            # letting the exception escape and pin the ContextVar copy in
            # memory for the lifetime of the asyncio task.
            for var, token in reversed(acquired):
                try:
                    var.reset(token)
                except (LookupError, ValueError):
                    logging.getLogger(__name__).warning(
                        "ContextVar token already consumed; possible mis-wrapped middleware",
                        exc_info=sys.exc_info(),
                    )
