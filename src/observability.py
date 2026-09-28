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
        return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))


_configured = False


def configure_logging(level: int = logging.INFO) -> None:
    """Install the JSON formatter on the root logger. Idempotent."""
    global _configured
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
    ``session_id`` (from request body / header) plus ``user_id`` (from JWT
    bearer) to ContextVars so every log line emitted while handling the
    request automatically carries the correlation IDs.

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
        import json as _json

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

        # user_id: extract from JWT bearer (best-effort, no signature check).
        # SECURITY NOTE: an attacker forging the Authorization header could plant
        # an arbitrary "sub" into log records — but the auth dependency
        # (Depends(require_customer)) will reject the request BEFORE any handler
        # runs, so the forged request produces no observable side effects beyond
        # a single log line of the attacker's own request. Not worth the cost
        # of duplicating JWT verification in the observability layer.
        uid = None
        auth_header = headers.get(b"authorization")
        if auth_header and auth_header.startswith(b"Bearer "):
            token = auth_header[len(b"Bearer "):].decode("utf-8", errors="ignore")
            try:
                # Decode payload only (no verification — auth dep does that)
                import base64
                payload_b64 = token.split(".", 2)[1] if token.count(".") >= 2 else ""
                # Pad base64
                payload_b64 += "=" * (-len(payload_b64) % 4)
                payload = _json.loads(base64.urlsafe_b64decode(payload_b64))
                uid = payload.get("sub")
            except Exception:
                # Malformed token → leave uid as None
                pass

        token_rid = request_id_var.set(rid)
        token_sid = session_id_var.set(sid)
        token_uid = user_id_var.set(uid)
        try:
            async def send_with_header(message):
                if message["type"] == "http.response.start":
                    out_headers = list(message.get("headers") or [])
                    out_headers.append((b"x-request-id", rid.encode("utf-8")))
                    message["headers"] = out_headers
                await send(message)
            await self.app(scope, receive, send_with_header)
        finally:
            request_id_var.reset(token_rid)
            session_id_var.reset(token_sid)
            user_id_var.reset(token_uid)
