"""Smoke tests for the structured JSON logging setup (Mục 9)."""
import io
import json
import logging

import pytest

from src.observability import (
    JsonFormatter,
    configure_logging,
    request_id_var,
    session_id_var,
    user_id_var,
)


def test_json_formatter_emits_parseable_line():
    """A normal info() call should produce one valid JSON line with our fields."""
    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="test.logger",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="hello %s",
        args=("world",),
        exc_info=None,
    )
    line = formatter.format(record)
    data = json.loads(line)
    assert data["level"] == "INFO"
    assert data["logger"] == "test.logger"
    assert data["msg"] == "hello world"
    assert "ts" in data


def test_context_vars_appear_in_output():
    """When a request_id is set, the JSON record should include it."""
    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="ctx.test", level=logging.INFO, pathname=__file__, lineno=1,
        msg="inside request", args=(), exc_info=None,
    )
    token = request_id_var.set("req_abc123")
    try:
        line = formatter.format(record)
    finally:
        request_id_var.reset(token)
    data = json.loads(line)
    assert data["request_id"] == "req_abc123"


def test_extras_are_included():
    """Custom extras (e.g. duration_ms) should be merged into the JSON."""
    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="extras.test", level=logging.INFO, pathname=__file__, lineno=1,
        msg="ran op", args=(), exc_info=None,
    )
    record.duration_ms = 42
    record.user_id = "u-1"
    line = formatter.format(record)
    data = json.loads(line)
    assert data["duration_ms"] == 42
    assert data["user_id"] == "u-1"


def test_configure_logging_is_idempotent():
    """Calling twice should not double-install our JSON handler."""
    configure_logging()
    # Count only handlers that use the JSON formatter
    json_handlers = [h for h in logging.getLogger().handlers
                     if isinstance(h.formatter, JsonFormatter)]
    assert len(json_handlers) == 1
    configure_logging()
    json_handlers = [h for h in logging.getLogger().handlers
                     if isinstance(h.formatter, JsonFormatter)]
    assert len(json_handlers) == 1


def test_session_and_user_ids_propagate():
    """When all 3 context vars are set, all 3 appear in the JSON output."""
    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="ctx.test", level=logging.INFO, pathname=__file__, lineno=1,
        msg="chat turn", args=(), exc_info=None,
    )
    t1 = request_id_var.set("req_xyz")
    t2 = session_id_var.set("sess-42")
    t3 = user_id_var.set("user-7")
    try:
        data = json.loads(formatter.format(record))
    finally:
        request_id_var.reset(t1)
        session_id_var.reset(t2)
        user_id_var.reset(t3)
    assert data["request_id"] == "req_xyz"
    assert data["session_id"] == "sess-42"
    assert data["user_id"] == "user-7"


def test_none_context_vars_are_omitted():
    """When context vars are unset (default), they should NOT appear as null."""
    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="ctx.test", level=logging.INFO, pathname=__file__, lineno=1,
        msg="plain log", args=(), exc_info=None,
    )
    # Reset to defaults
    t1 = request_id_var.set(None)
    t2 = session_id_var.set(None)
    t3 = user_id_var.set(None)
    try:
        data = json.loads(formatter.format(record))
    finally:
        request_id_var.reset(t1)
        session_id_var.reset(t2)
        user_id_var.reset(t3)
    assert "request_id" not in data
    assert "session_id" not in data
    assert "user_id" not in data


def test_middleware_handles_duplicate_headers():
    """ASGI headers can be a list with duplicate keys. Middleware must use last-wins
    (matching the behaviour dict() previously gave) instead of crashing or losing
    values silently on a different branch."""
    import asyncio
    from src.observability import RequestContextMiddleware

    captured_session_id = {}
    captured_user_id = {}
    response_headers = []

    async def fake_app(scope, receive, send):
        # Capture the context that was active while the app ran
        captured_session_id["value"] = session_id_var.get()
        captured_user_id["value"] = user_id_var.get()
        # Emit a valid 2-message ASGI response: start + body.
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b""})

    middleware = RequestContextMiddleware(fake_app)
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/test",
        "headers": [
            (b"x-session-id", b"first-session"),
            (b"x-session-id", b"second-session"),  # duplicate
        ],
    }

    async def receive():
        return {"type": "http.request", "body": b""}

    sent = []
    async def send(msg):
        sent.append(msg)

    asyncio.run(middleware(scope, receive, send))
    # The second X-Session-Id value should win
    assert captured_session_id["value"] == "second-session", \
        f"Expected 'second-session', got {captured_session_id['value']!r}"
    # The x-request-id we generated should have been added to the http.response.start
    # headers (find the start message and inspect its headers list).
    start_msg = next((m for m in sent if m.get("type") == "http.response.start"), None)
    assert start_msg is not None, f"No http.response.start in sent: {sent!r}"
    assert any(k == b"x-request-id" for k, _ in start_msg.get("headers", [])), \
        f"x-request-id missing from response start headers: {start_msg!r}"
