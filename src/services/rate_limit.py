"""In-process abuse protection: per-IP request limits and staff login lockout.

State lives in this process (the backend runs one uvicorn worker), so it resets
on restart and is not shared across replicas. That is enough to stop scripted
account creation, password guessing and guest-quota bypass on a single node;
a multi-replica deployment should move these counters to Redis.
"""

from __future__ import annotations

import json
import threading
import time
from collections import deque
from dataclasses import dataclass

from src.config import get_settings


class SlidingWindow:
    """Counts events per key inside a rolling time window."""

    def __init__(self) -> None:
        self._events: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window_s: float, now: float | None = None) -> float | None:
        """Record one event; return seconds to wait when the limit is exceeded."""
        now = time.monotonic() if now is None else now
        with self._lock:
            events = self._events.setdefault(key, deque())
            while events and events[0] <= now - window_s:
                events.popleft()
            if len(events) >= limit:
                return max(1.0, events[0] + window_s - now)
            events.append(now)
            return None

    def recent(self, key: str, window_s: float, now: float | None = None) -> list[float]:
        """Event times still inside the window, oldest first."""
        now = time.monotonic() if now is None else now
        with self._lock:
            events = self._events.get(key)
            if not events:
                return []
            while events and events[0] <= now - window_s:
                events.popleft()
            return list(events)

    def clear(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._events.clear()
            else:
                self._events.pop(key, None)


@dataclass(frozen=True)
class Rule:
    name: str
    method: str
    path: str
    limit: int
    window_s: int
    guest_only: bool = False
    message: str = "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút."


def _rules() -> list[Rule]:
    s = get_settings()
    return [
        Rule("login", "POST", "/api/v1/auth/token", s.login_rate_per_minute, 60,
             message="Bạn đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút."),
        Rule("register", "POST", "/api/v1/auth/register/customer", s.register_rate_per_hour, 3600,
             message="Đã tạo quá nhiều tài khoản từ mạng này. Vui lòng thử lại sau."),
        Rule("chat", "POST", "/api/v1/chat", s.chat_rate_per_minute, 60),
        Rule("guest-chat", "POST", "/api/v1/chat", s.guest_chat_per_ip_per_day, 86400, guest_only=True,
             message="GUEST_CHAT_LIMIT_REACHED"),
    ]


requests = SlidingWindow()
staff_failures = SlidingWindow()


def client_ip(scope: dict, headers: dict[bytes, bytes]) -> str:
    if get_settings().trust_proxy_headers:
        # nginx sets X-Real-IP to $remote_addr, overwriting any client value.
        real_ip = headers.get(b"x-real-ip", b"").decode("latin-1").strip()
        if real_ip:
            return real_ip
    client = scope.get("client")
    return client[0] if client else "unknown"


class RateLimitMiddleware:
    """Pure ASGI middleware: rejects over-limit requests with 429 before routing."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not get_settings().rate_limit_enabled:
            await self.app(scope, receive, send)
            return
        method, path = scope.get("method", ""), scope.get("path", "")
        matching = [rule for rule in _rules() if rule.method == method and rule.path == path]
        if not matching:
            await self.app(scope, receive, send)
            return
        headers = {key.lower(): value for key, value in scope.get("headers") or []}
        ip = client_ip(scope, headers)
        signed_in = headers.get(b"authorization", b"").lower().startswith(b"bearer ")
        for rule in matching:
            if rule.guest_only and signed_in:
                continue
            retry_after = requests.hit(f"{rule.name}:{ip}", rule.limit, rule.window_s)
            if retry_after is not None:
                await _reject(send, retry_after, rule.message, 403 if rule.guest_only else 429)
                return
        await self.app(scope, receive, send)


async def _reject(send, retry_after: float, detail: str, status: int) -> None:
    # Guest daily cap reuses the chat endpoint's own 403 contract so the UI shows its login gate.
    body = json.dumps({"detail": detail}, ensure_ascii=False).encode("utf-8")
    await send({"type": "http.response.start", "status": status, "headers": [
        (b"content-type", b"application/json; charset=utf-8"),
        (b"retry-after", str(int(retry_after)).encode()),
        (b"content-length", str(len(body)).encode()),
    ]})
    await send({"type": "http.response.body", "body": body})


def staff_lock_remaining(username: str) -> float | None:
    """Seconds left on a staff lockout, or None when the account may try again."""
    s = get_settings()
    window = s.staff_lockout_minutes * 60
    failures = staff_failures.recent(username.strip().lower(), window)
    if len(failures) < s.staff_lockout_attempts:
        return None
    # Locked until the oldest failure in the window ages out.
    return max(1.0, failures[0] + window - time.monotonic())


def record_staff_failure(username: str) -> None:
    s = get_settings()
    staff_failures.hit(username.strip().lower(), s.staff_lockout_attempts, s.staff_lockout_minutes * 60)


def clear_staff_failures(username: str) -> None:
    staff_failures.clear(username.strip().lower())


def reset_all() -> None:
    """Test helper: forget every counter."""
    requests.clear()
    staff_failures.clear()
