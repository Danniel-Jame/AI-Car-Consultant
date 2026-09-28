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
