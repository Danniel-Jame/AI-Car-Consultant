from uuid import uuid4

import pytest
import pytest_asyncio

from src.models.user import User, UserRole
from src.services.auth import create_access_token, get_password_hash


@pytest_asyncio.fixture
async def customer_user(client, db_session):
    user_id = f"cust-{uuid4()}"
    user = User(
        id=user_id,
        username=f"user_{uuid4().hex[:8]}",
        password_hash=get_password_hash("password123"),
        role=UserRole.CUSTOMER,
        full_name="Nguyễn Văn Test",
        phone=None,  # Not set initially
        email="test@example.com",
        city="hn",
    )
    db_session.add(user)
    db_session.commit()
    token = create_access_token({"sub": user.username})
    return user, token


@pytest.mark.asyncio
async def test_chat_phone_matches_and_updates_consultation_profile(client, db_session, customer_user):
    user, token = customer_user
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Verify initially user has no phone in profile / me
    me_resp = await client.get("/api/v1/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["phone"] is None

    # 2. Customer chats with Vera and provides phone number
    chat_resp = await client.post(
        "/api/v1/chat",
        headers=headers,
        json={
            "message": "Số điện thoại của mình là 0912345678",
        },
    )
    assert chat_resp.status_code == 200
    data = chat_resp.json()

    # Response should acknowledge phone number and mention hồ sơ tư vấn
    assert "0912345678" in data["response"]
    assert "hồ sơ tư vấn" in data["response"].lower()
    assert data.get("customer_contact", {}).get("phone") == "0912345678"

    # 3. Check /auth/me to verify user model in DB has been updated
    me_after = await client.get("/api/v1/auth/me", headers=headers)
    assert me_after.status_code == 200
    assert me_after.json()["phone"] == "0912345678"

    # 4. Check /profile to verify customer profile has phone
    prof_resp = await client.get("/api/v1/profile", headers=headers)
    assert prof_resp.status_code == 200
    assert prof_resp.json()["phone"] == "0912345678"
