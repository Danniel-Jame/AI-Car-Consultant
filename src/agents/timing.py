"""Opt-in per-request chat timing without logging prompts or customer data."""

import logging
import os
from contextlib import contextmanager
from contextvars import ContextVar
from time import perf_counter

from sqlalchemy import event
from sqlalchemy.engine import Engine

log = logging.getLogger(__name__)
_trace: ContextVar[dict | None] = ContextVar("chat_timing", default=None)


def enabled() -> bool:
    return os.getenv("CHAT_PROFILE_TIMING") == "1"


def start() -> tuple[dict, object]:
    trace = {"stages": [], "db_queries": 0, "llm_calls": 0}
    return trace, _trace.set(trace)


def finish(trace: dict, token: object, total_ms: float) -> None:
    _trace.reset(token)
    log.warning("chat_timing total_ms=%.1f db_queries=%d llm_calls=%d stages=%s",
                total_ms, trace["db_queries"], trace["llm_calls"], trace["stages"])


@contextmanager
def stage(name: str):
    trace = _trace.get()
    if trace is None:
        yield
        return
    started = perf_counter()
    try:
        yield
    finally:
        trace["stages"].append({"name": name, "ms": round((perf_counter() - started) * 1000, 1)})


async def invoke_llm(llm, messages, name: str):
    import asyncio
    trace = _trace.get()
    if trace is None:
        try:
            return await llm.ainvoke(messages)
        except Exception:
            await asyncio.sleep(1.0)
            return await llm.ainvoke(messages)

    trace["llm_calls"] += 1
    input_chars = sum(len(str(message.content)) for message in messages)
    started = perf_counter()
    try:
        try:
            response = await llm.ainvoke(messages)
        except Exception:
            await asyncio.sleep(1.0)
            response = await llm.ainvoke(messages)

        usage = getattr(response, "usage_metadata", None) or {}
        trace["stages"].append({"name": name, "ms": round((perf_counter() - started) * 1000, 1),
                                "input_chars": input_chars, "input_tokens": usage.get("input_tokens"),
                                "output_tokens": usage.get("output_tokens")})
        return response
    except Exception as exc:
        trace["stages"].append({"name": name, "ms": round((perf_counter() - started) * 1000, 1),
                                "input_chars": input_chars, "error_type": type(exc).__name__})
        raise


@event.listens_for(Engine, "before_cursor_execute")
def _count_query(_conn, _cursor, _statement, _parameters, _context, _executemany):
    trace = _trace.get()
    if trace is not None:
        trace["db_queries"] += 1
