"""Smoke tests for the structured JSON logging setup (Mục 9)."""
import asyncio
import json
import logging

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


def test_json_formatter_escapes_non_ascii():
    """ensure_ascii=True: Vietnamese text must be escaped to ASCII-safe \\uXXXX."""
    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="vietnamese.logger",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Chi phí sạc pin: mức giá VND",
        args=(),
        exc_info=None,
    )
    line = formatter.format(record)
    # Must not raise on decode — output must be valid ASCII
    line.encode("ascii", errors="strict")
    # json.loads should reconstruct the original Unicode
    data = json.loads(line)
    assert data["msg"] == "Chi phí sạc pin: mức giá VND"
    # The line itself contains \u escapes, not raw UTF-8 bytes
    assert "mức" not in line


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
    json_handlers = [h for h in logging.getLogger().handlers
                     if isinstance(h.formatter, JsonFormatter)]
    assert len(json_handlers) == 1
    configure_logging()
    json_handlers = [h for h in logging.getLogger().handlers
                     if isinstance(h.formatter, JsonFormatter)]
    assert len(json_handlers) == 1


def test_request_and_session_ids_propagate():
    """When request_id and session_id are set, both appear in the JSON output.
    user_id is no longer auto-extracted from JWT (security: don't trust
    unverified tokens); it must be set explicitly by the auth-validated handler.
    """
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
    # user_id, if explicitly set by an auth-validated handler, still propagates.
    assert data["user_id"] == "user-7"


def test_none_context_vars_are_omitted():
    """When context vars are unset (default), they should NOT appear as null."""
    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="ctx.test", level=logging.INFO, pathname=__file__, lineno=1,
        msg="plain log", args=(), exc_info=None,
    )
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


def test_middleware_does_not_set_user_id_from_jwt():
    """The middleware must NOT decode the JWT — user_id is left None so that the
    handler (after auth verification) sets it explicitly. This prevents log
    forgery via a fake Authorization header.
    """
    from src.observability import RequestContextMiddleware

    captured: dict[str, object] = {}

    async def fake_app(scope, receive, send):
        captured["uid"] = user_id_var.get()
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b""})

    middleware = RequestContextMiddleware(fake_app)
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/test",
        # Fake bearer with sub=victim — must NOT propagate to log context.
        "headers": [(b"authorization", b"Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ2aWN0aW0ifQ.")],
    }

    async def receive():
        return {"type": "http.request", "body": b""}

    async def send(msg):
        pass

    asyncio.run(middleware(scope, receive, send))
    assert captured["uid"] is None, (
        "Middleware leaked user_id from unverified JWT — security regression"
    )


def test_middleware_handles_duplicate_headers():
    """ASGI headers can be a list with duplicate keys. Middleware must use last-wins
    (matching the behaviour dict() previously gave) instead of crashing or losing
    values silently on a different branch.

    Uses a real Starlette app behind the middleware so we exercise the actual
    ASGI chain (ServerErrorMiddleware + ExceptionMiddleware + routing) — a
    hand-rolled fake app hides bugs like the wrong ASGI message-type name.
    """
    from starlette.applications import Starlette
    from starlette.requests import Request
    from starlette.responses import JSONResponse
    from starlette.routing import Route

    from src.observability import RequestContextMiddleware

    captured: dict[str, object] = {}

    async def echo_endpoint(request: Request):
        # Capture context-vars that the middleware set, AND read the raw header
        # the app received so we can verify the duplicate-header semantics.
        captured["session_id"] = session_id_var.get()
        captured["x_session_id_seen"] = request.headers.get("x-session-id")
        return JSONResponse({"ok": True})

    app = Starlette(routes=[Route("/echo", echo_endpoint)])
    app.add_middleware(RequestContextMiddleware)

    scope = {
        "type": "http",
        "method": "GET",
        "path": "/echo",
        "headers": [
            (b"x-session-id", b"first-session"),
            (b"x-session-id", b"second-session"),  # duplicate
        ],
        "query_string": b"",
    }

    async def receive():
        return {"type": "http.request", "body": b""}

    response_messages: list[dict] = []
    async def send(msg):
        response_messages.append(msg)

    asyncio.run(app(scope, receive, send))
    # 1) The middleware's last-wins semantics should be visible to the app.
    assert captured["session_id"] == "second-session", (
        f"Expected 'second-session' from last-occurrence header, "
        f"got {captured['session_id']!r}"
    )
    # 2) The x-request-id we generated should have been added to the response.
    start_msg = next(
        (m for m in response_messages if m.get("type") == "http.response.start"),
        None,
    )
    assert start_msg is not None, f"No http.response.start in response: {response_messages!r}"
    assert any(k == b"x-request-id" for k, _ in start_msg.get("headers", [])), (
        f"x-request-id missing from response start headers: {start_msg!r}"
    )


class _StubSettings:
    def __init__(self, dsn: str = "") -> None:
        self.sentry_dsn = dsn
        self.app_env = "test"
        self.app_release = ""
        self.sentry_traces_sample_rate = 0.1


def test_init_sentry_is_noop_without_dsn(monkeypatch):
    """Empty SENTRY_DSN must disable Sentry: return False, never call init()."""
    import src.observability as obs

    monkeypatch.setattr(obs, "get_settings", lambda: _StubSettings(dsn=""))
    calls: list[dict] = []
    monkeypatch.setattr(obs.sentry_sdk, "init", lambda **kwargs: calls.append(kwargs))

    assert obs.init_sentry() is False
    assert calls == []


def test_init_sentry_initialises_with_scrubber_when_configured(monkeypatch):
    """A configured DSN initialises Sentry with PII off and the scrubber attached."""
    import src.observability as obs

    monkeypatch.setattr(obs, "get_settings", lambda: _StubSettings(dsn="https://k@example.ingest.sentry.io/1"))
    calls: list[dict] = []
    monkeypatch.setattr(obs.sentry_sdk, "init", lambda **kwargs: calls.append(kwargs))

    assert obs.init_sentry() is True
    assert len(calls) == 1
    assert calls[0]["send_default_pii"] is False
    assert calls[0]["max_request_body_size"] == "never"
    assert calls[0]["before_send"] is obs._scrub
    assert calls[0]["traces_sample_rate"] == 0.1


def test_scrub_removes_cookies_body_and_sensitive_headers():
    """_scrub must drop request cookies/body, auth headers, and non-id user data."""
    from src.observability import _scrub

    event = {
        "request": {
            "cookies": {"session": "secret"},
            "data": {"message": "never send chat text"},
            "headers": {
                "Authorization": "Bearer should-not-leak",
                "cookie": "session=secret",
                "X-Api-Key": "should-not-leak",
                "Accept": "application/json",
            },
        },
        "user": {"id": "u-1", "email": "a@b.com", "username": "ada", "ip_address": "1.2.3.4"},
    }

    result = _scrub(event, {})

    assert "cookies" not in result["request"]
    assert "data" not in result["request"]
    headers = result["request"]["headers"]
    assert "Authorization" not in headers
    assert "cookie" not in headers
    assert "X-Api-Key" not in headers
    assert headers["Accept"] == "application/json"
    assert result["user"] == {"id": "u-1"}


def test_scrub_tolerates_missing_fields():
    """_scrub must be safe on events without a request/user section."""
    from src.observability import _scrub

    event: dict = {"message": "boom"}
    assert _scrub(event, {}) == {"message": "boom"}
