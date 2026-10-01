import pytest


@pytest.mark.asyncio
async def test_health(client):
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["database"] == "ok"
    assert data["cache"] == "disabled"


@pytest.mark.asyncio
async def test_chat_empty_message(client):
    # Guest chat is allowed (2026-09-30 owner decision): an empty message
    # fails request validation, not authentication.
    response = await client.post("/api/v1/chat", json={"message": ""})
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_chat_guest_allowed_but_no_stored_session(client):
    # Guests chat against a server-persisted guest session with quota
    # (GUEST_AI_MESSAGE_LIMIT=5); they can never reach an owned session.
    response = await client.post(
        "/api/v1/chat", json={"message": "Tư vấn xe gia đình", "guest_client_id": "guest-test-1"})
    assert response.status_code == 200
    body = response.json()
    assert body["session_id"] is not None
    assert body["guest_remaining_turns"] == 4
    assert body["response_mode"]

    response = await client.post(
        "/api/v1/chat", json={"message": "hello", "session_id": "session-x",
                              "guest_client_id": "guest-test-1"}
    )
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_guest_quota_enforced_after_five_turns(client):
    for _ in range(5):
        response = await client.post(
            "/api/v1/chat", json={"message": "Tư vấn xe gia đình", "guest_client_id": "guest-quota-1"})
        assert response.status_code == 200
    gated = await client.post(
        "/api/v1/chat", json={"message": "one more", "guest_client_id": "guest-quota-1"})
    assert gated.status_code == 403
    assert gated.json()["detail"] == "GUEST_CHAT_LIMIT_REACHED"


@pytest.mark.asyncio
async def test_agent_status(client):
    response = await client.get("/api/v1/status")
    assert response.status_code == 200
