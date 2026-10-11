"""Per-IP rate limits, guest chat cap per IP, staff lockout and password length."""

from uuid import uuid4

import pytest

from src.config import get_settings
from src.models.user import User, UserRole
from src.services.auth import create_access_token, get_password_hash


@pytest.fixture
def tight_limits(monkeypatch):
    settings = get_settings()
    for name, value in {"login_rate_per_minute": 3, "register_rate_per_hour": 2,
                        "guest_chat_per_ip_per_day": 2, "staff_lockout_attempts": 3}.items():
        monkeypatch.setattr(settings, name, value)
    return settings


@pytest.mark.asyncio
async def test_login_is_rate_limited_per_ip(client, tight_limits):
    for _ in range(3):
        response = await client.post("/api/v1/auth/token", data={"username": "nobody", "password": "wrong-pass"})
        assert response.status_code == 401
    blocked = await client.post("/api/v1/auth/token", data={"username": "nobody", "password": "wrong-pass"})
    assert blocked.status_code == 429
    assert int(blocked.headers["retry-after"]) >= 1
    assert "thử lại" in blocked.json()["detail"]


@pytest.mark.asyncio
async def test_customer_registration_is_rate_limited_per_ip(client, tight_limits):
    for _ in range(2):
        created = await client.post("/api/v1/auth/register/customer",
                                    json={"username": f"rl_{uuid4().hex[:8]}", "password": "long-enough-1"})
        assert created.status_code == 200
    blocked = await client.post("/api/v1/auth/register/customer",
                                json={"username": f"rl_{uuid4().hex[:8]}", "password": "long-enough-1"})
    assert blocked.status_code == 429


@pytest.mark.asyncio
async def test_guest_chat_cap_is_per_ip_not_per_client_id(client, tight_limits):
    # Rotating guest_client_id must not reset the per-IP daily cap. The cap is
    # enforced before routing, so the request body never reaches the agent.
    statuses = []
    for _ in range(3):
        response = await client.post("/api/v1/chat", json={"message": "xin chào",
                                                             "guest_client_id": f"g-{uuid4().hex}"})
        statuses.append(response.status_code)
    assert statuses[2] == 403
    assert (await client.post("/api/v1/chat", json={"message": "x", "guest_client_id": "another"})
            ).json()["detail"] == "GUEST_CHAT_LIMIT_REACHED"


@pytest.mark.asyncio
async def test_signed_in_chat_is_not_counted_against_guest_cap(client, tight_limits):
    headers = {"Authorization": "Bearer not-a-real-token"}
    for _ in range(3):
        response = await client.post("/api/v1/chat", json={"message": "x"}, headers=headers)
        assert response.status_code != 403 or response.json()["detail"] != "GUEST_CHAT_LIMIT_REACHED"


@pytest.mark.asyncio
async def test_staff_account_locks_after_repeated_failures(client, db_session, tight_limits, monkeypatch):
    monkeypatch.setattr(tight_limits, "login_rate_per_minute", 100)
    db_session.add(User(id="lock-staff", username="lock-staff", role=UserRole.CONSULTANT,
                        password_hash=get_password_hash("correct-horse-battery")))
    db_session.commit()
    for _ in range(3):
        wrong = await client.post("/api/v1/auth/token", data={"username": "lock-staff", "password": "bad-guess"})
        assert wrong.status_code == 401
    # Even the right password is refused while locked.
    locked = await client.post("/api/v1/auth/token",
                               data={"username": "lock-staff", "password": "correct-horse-battery"})
    assert locked.status_code == 429
    assert "tạm khóa" in locked.json()["detail"]


@pytest.mark.asyncio
async def test_customer_accounts_are_not_locked_out(client, db_session, tight_limits, monkeypatch):
    monkeypatch.setattr(tight_limits, "login_rate_per_minute", 100)
    db_session.add(User(id="lock-cust", username="lock-cust", role=UserRole.CUSTOMER,
                        password_hash=get_password_hash("customer-password")))
    db_session.commit()
    for _ in range(5):
        await client.post("/api/v1/auth/token", data={"username": "lock-cust", "password": "bad-guess"})
    ok = await client.post("/api/v1/auth/token", data={"username": "lock-cust", "password": "customer-password"})
    assert ok.status_code == 200


@pytest.mark.asyncio
async def test_successful_staff_login_clears_failures(client, db_session, tight_limits, monkeypatch):
    monkeypatch.setattr(tight_limits, "login_rate_per_minute", 100)
    db_session.add(User(id="clear-staff", username="clear-staff", role=UserRole.ADMIN,
                        password_hash=get_password_hash("admin-password-long")))
    db_session.commit()
    for _ in range(2):
        await client.post("/api/v1/auth/token", data={"username": "clear-staff", "password": "bad"})
    assert (await client.post("/api/v1/auth/token",
                              data={"username": "clear-staff", "password": "admin-password-long"})).status_code == 200
    for _ in range(2):
        await client.post("/api/v1/auth/token", data={"username": "clear-staff", "password": "bad"})
    assert (await client.post("/api/v1/auth/token",
                              data={"username": "clear-staff", "password": "admin-password-long"})).status_code == 200


@pytest.mark.asyncio
async def test_password_minimum_lengths(client, db_session):
    short = await client.post("/api/v1/auth/register/customer",
                              json={"username": f"pw_{uuid4().hex[:8]}", "password": "short7!"})
    assert short.status_code == 422
    assert "8" in short.json()["detail"]
    ok = await client.post("/api/v1/auth/register/customer",
                           json={"username": f"pw_{uuid4().hex[:8]}", "password": "eight888"})
    assert ok.status_code == 200

    db_session.add(User(id="pw-admin", username="pw-admin", role=UserRole.ADMIN,
                        password_hash=get_password_hash("admin-password-long")))
    db_session.commit()
    admin = {"Authorization": f"Bearer {create_access_token({'sub': 'pw-admin'})}"}
    weak_staff = await client.post("/api/v1/auth/register/consultant", headers=admin,
                                   json={"username": f"st_{uuid4().hex[:8]}", "password": "elevenchars"})
    assert weak_staff.status_code == 422
    strong_staff = await client.post("/api/v1/auth/register/consultant", headers=admin,
                                     json={"username": f"st_{uuid4().hex[:8]}", "password": "twelve-chars"})
    assert strong_staff.status_code == 200
