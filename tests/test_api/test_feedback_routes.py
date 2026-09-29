"""Smoke tests for the /feedback endpoint (Mục 5)."""

import pytest
import pytest_asyncio
from sqlalchemy import select

from src.models.feedback import MessageFeedback
from src.models.session import SessionStateRecord
from src.models.user import User, UserRole
from src.services.auth import create_access_token, get_password_hash


@pytest_asyncio.fixture(autouse=True)
async def auth_context(client, db_session):
    db_session.add_all([
        User(id="fb-customer", username="fb-customer", password_hash=get_password_hash("test"), role=UserRole.CUSTOMER),
        User(id="fb-consultant", username="fb-consultant", password_hash=get_password_hash("test"), role=UserRole.CONSULTANT),
    ])
    # Need a session row because message_feedback.session_id FK → sessions.session_id
    db_session.add(SessionStateRecord(session_id="s-fb-1", user_id="fb-customer"))
    db_session.commit()
    client.headers["Authorization"] = f"Bearer {create_access_token({'sub': 'fb-customer'})}"


@pytest.mark.asyncio
async def test_submit_thumbs_up_persists(client, db_session):
    payload = {"session_id": "s-fb-1", "message_id": "m-1", "rating": "up"}
    r = await client.post("/api/v1/feedback", json=payload)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["rating"] == "up"
    assert body["session_id"] == "s-fb-1"
    assert body["user_id"] == "fb-customer"

    rows = db_session.execute(select(MessageFeedback)).scalars().all()
    assert len(rows) == 1
    assert rows[0].id.startswith("fb_")


@pytest.mark.asyncio
async def test_submit_with_comment(client):
    r = await client.post(
        "/api/v1/feedback",
        json={"session_id": "s-fb-1", "message_id": "m-2", "rating": "down", "comment": "Sai thông tin pin"},
    )
    assert r.status_code == 201, r.text
    assert r.json()["comment"] == "Sai thông tin pin"


@pytest.mark.asyncio
async def test_invalid_rating_rejected(client):
    r = await client.post(
        "/api/v1/feedback",
        json={"session_id": "s-fb-1", "message_id": "m-3", "rating": "meh"},
    )
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_unauthenticated_rejected(client):
    client.headers.pop("Authorization", None)
    r = await client.post(
        "/api/v1/feedback",
        json={"session_id": "s-fb-1", "message_id": "m-4", "rating": "up"},
    )
    assert r.status_code in (401, 403)


@pytest.mark.asyncio
async def test_summary_aggregates(client):
    # Submit 3 ups and 1 down
    for i, rating in enumerate(["up", "up", "up", "down"]):
        await client.post(
            "/api/v1/feedback",
            json={"session_id": "s-fb-1", "message_id": f"m-{i}", "rating": rating},
        )
    client.headers["Authorization"] = f"Bearer {create_access_token({'sub': 'fb-consultant'})}"
    r = await client.get("/api/v1/feedback/summary")
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 4
    assert body["up"] == 3
    assert body["down"] == 1
    assert body["satisfaction_rate"] == 0.75
    assert body["recent"] == []
