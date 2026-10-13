"""In-process fan-out of staff events to open notification streams (SSE).

The backend runs one uvicorn worker (see ``rate_limit``), so subscribers live
in this process. Publishers are usually sync endpoints running in the thread
pool; events cross into each subscriber's event loop with
``call_soon_threadsafe``. A multi-replica deployment should move this to
Redis pub/sub or Postgres LISTEN/NOTIFY.

Streams are best effort: a client that reconnects reloads its notification
list, so a dropped event is never lost data.
"""

from __future__ import annotations

import asyncio
import json
import threading
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass, field

QUEUE_LIMIT = 100
KEEPALIVE_S = 15.0


@dataclass(eq=False)
class Subscription:
    user_id: str
    loop: asyncio.AbstractEventLoop
    queue: asyncio.Queue = field(default_factory=lambda: asyncio.Queue(QUEUE_LIMIT))


def _offer(queue: asyncio.Queue, event: dict) -> None:
    try:
        queue.put_nowait(event)
    except asyncio.QueueFull:
        # A stalled client: drop its backlog and ask it to reload once.
        while not queue.empty():
            queue.get_nowait()
        queue.put_nowait({"type": "resync"})


class NotificationBroker:
    def __init__(self) -> None:
        self._subs: dict[str, set[Subscription]] = {}
        self._lock = threading.Lock()

    def subscribe(self, user_id: str) -> Subscription:
        sub = Subscription(user_id=user_id, loop=asyncio.get_running_loop())
        with self._lock:
            self._subs.setdefault(user_id, set()).add(sub)
        return sub

    def unsubscribe(self, sub: Subscription) -> None:
        with self._lock:
            subs = self._subs.get(sub.user_id)
            if subs is not None:
                subs.discard(sub)
                if not subs:
                    del self._subs[sub.user_id]

    def publish(self, user_id: str, event: dict) -> None:
        with self._lock:
            targets = list(self._subs.get(user_id, ()))
        for sub in targets:
            try:
                sub.loop.call_soon_threadsafe(_offer, sub.queue, event)
            except RuntimeError:
                # The subscriber's loop already closed; its stream is gone.
                self.unsubscribe(sub)

    def subscriber_count(self, user_id: str | None = None) -> int:
        with self._lock:
            if user_id is not None:
                return len(self._subs.get(user_id, ()))
            return sum(len(subs) for subs in self._subs.values())

    def reset(self) -> None:
        with self._lock:
            self._subs.clear()


broker = NotificationBroker()


def sse_frame(event: dict) -> str:
    return f"event: {event.get('type', 'message')}\ndata: {json.dumps(event, default=str, ensure_ascii=False)}\n\n"


async def event_stream(
    sub: Subscription,
    is_disconnected: Callable[[], Awaitable[bool]],
    keepalive_s: float = KEEPALIVE_S,
) -> AsyncIterator[str]:
    """SSE frames for one subscription until the client goes away."""
    try:
        yield sse_frame({"type": "ready"})
        while True:
            try:
                event = await asyncio.wait_for(sub.queue.get(), timeout=keepalive_s)
            except TimeoutError:
                if await is_disconnected():
                    break
                # Comment frame: keeps proxies from closing an idle stream.
                yield ": keepalive\n\n"
                continue
            yield sse_frame(event)
    finally:
        broker.unsubscribe(sub)
