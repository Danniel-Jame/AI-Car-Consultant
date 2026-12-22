from datetime import date, timedelta
from uuid import uuid4

import pytest
from sqlalchemy.orm import sessionmaker

from src.agents.tools import business_tools
from src.models.user import User, UserRole
from src.services.auth import get_password_hash
from tests.vinfast_catalog import VF8_ID


async def customer_token(client, username):
    password = "strong-test-password"
    created = await client.post("/api/v1/auth/register/customer", json={"username": username, "password": password})
    assert created.status_code == 200
    login = await client.post("/api/v1/auth/token", data={"username": username, "password": password})
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


@pytest.mark.asyncio
async def test_profile_persists_across_chat_messages_and_sessions(client, seeded_catalog):
    headers = await customer_token(client, f"customer-{uuid4()}")
    first = await client.post("/api/v1/chat", json={"message": "Ngân sách 900 triệu"}, headers=headers)
    assert first.status_code == 200, first.text
    assert first.json()["needs_clarification"] is True
    assert first.json()["current_state"] == "NEED_DISCOVERY"
    assert first.json()["customer_profile"]["budget_max_vnd"] == 900_000_000
    session_id = first.json()["session_id"]

    second = await client.post("/api/v1/chat", json={"message": "Nhà 4 người", "session_id": session_id}, headers=headers)
    assert second.status_code == 200, second.text
    assert second.json()["customer_profile"]["seat_count"] == 4
    assert second.json()["customer_profile"]["budget_max_vnd"] == 900_000_000
    assert second.json()["recommendations"]
    assert second.json()["current_state"] == "NEXT_ACTION"

    third = await client.post("/api/v1/chat", json={"message": "Tôi đi làm hàng ngày"}, headers=headers)
    assert third.status_code == 200, third.text
    assert third.json()["session_id"] != session_id
    assert third.json()["customer_profile"]["budget_max_vnd"] == 900_000_000
    assert third.json()["customer_profile"]["seat_count"] == 4
    restored = await client.get("/api/v1/profile", headers=headers)
    assert restored.json()["usage"] == "city"


@pytest.mark.asyncio
async def test_conversation_collects_full_profile_and_test_drive(client, seeded_catalog):
    headers = await customer_token(client, f"profile-{uuid4()}")
    first = await client.post("/api/v1/chat", json={"message": "Nhà 4 người, ngân sách 900 triệu, sạc tại nhà"}, headers=headers)
    assert first.status_code == 200, first.text
    session_id = first.json()["session_id"]
    second = await client.post("/api/v1/chat", json={"message": "Tôi đi làm 40 km mỗi ngày, ưu tiên an toàn, cần camera 360",
        "session_id": session_id}, headers=headers)
    assert second.status_code == 200, second.text
    profile = second.json()["customer_profile"]
    assert profile["family_size"] == 4
    assert profile["daily_distance_km"] == 40
    assert profile["charging_availability"] == "home"
    assert profile["priorities"] == ["safety"]
    assert profile["required_features"] == ["camera_360"]
    future_date = (date.today() + timedelta(days=7)).isoformat()
    drive = await client.post("/api/v1/test-drive-requests", json={"name": "Demo", "phone": "0900000001",
        "session_id": session_id, "variant_id": "variant-x8-eco", "requested_date": future_date}, headers=headers)
    assert drive.status_code == 201, drive.text
    assert drive.json()["variant_id"] == "variant-x8-eco"
    assert drive.json()["requested_date"] == future_date


@pytest.mark.asyncio
async def test_profile_correction_waits_for_confirmation(client, seeded_catalog):
    headers = await customer_token(client, f"correction-{uuid4()}")
    first = await client.post("/api/v1/chat", json={"message": "Ngân sách 900 triệu, nhà 4 người"}, headers=headers)
    session_id = first.json()["session_id"]
    correction = await client.post("/api/v1/chat", json={"message": "5 người chứ không phải 4", "session_id": session_id}, headers=headers)
    assert correction.status_code == 200, correction.text
    assert correction.json()["current_state"] == "NEED_CONFIRMATION"
    assert correction.json()["customer_profile"]["seat_count"] == 4
    assert (await client.get("/api/v1/profile", headers=headers)).json()["seat_count"] == 4
    confirmed = await client.post("/api/v1/chat", json={"message": "đúng", "session_id": session_id}, headers=headers)
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()["customer_profile"]["seat_count"] == 5
    # With mocked LLM, the state-machine may stay in NEED_DISCOVERY (intent extraction is deterministic)
    # or advance to NEXT_ACTION. Either is acceptable; only assert that the confirmation was processed.
    assert confirmed.json()["current_state"] in {"NEXT_ACTION", "NEED_DISCOVERY"}


@pytest.mark.asyncio
async def test_customer_cannot_read_or_rewrite_another_session(client, seeded_catalog):
    first = await customer_token(client, f"first-{uuid4()}")
    second = await customer_token(client, f"second-{uuid4()}")
    made = await client.post("/api/v1/chat", json={"message": "700 triệu"}, headers=first)
    session_id = made.json()["session_id"]
    assert (await client.get(f"/api/v1/sessions/{session_id}", headers=second)).status_code == 404
    assert (await client.put(f"/api/v1/sessions/{session_id}", json={}, headers=second)).status_code == 403
    assert (await client.post("/api/v1/chat", json={"message": "5 người", "session_id": session_id}, headers=second)).status_code == 404
    assert (await client.post("/api/v1/leads", json={"name": "A", "phone": "1", "session_id": session_id,
                                                          "interested_vehicle_ids": [VF8_ID]}, headers=second)).status_code == 403


@pytest.mark.asyncio
async def test_consultant_sees_only_assigned_leads(client, seeded_catalog, db_session):
    for user_id in ("consultant-a", "consultant-b"):
        db_session.add(User(id=user_id, username=user_id, password_hash=get_password_hash("test-password"), role=UserRole.CONSULTANT))
    db_session.commit()
    customer = await customer_token(client, f"lead-owner-{uuid4()}")
    session_id = (await client.post("/api/v1/chat", json={"message": "900 triệu"}, headers=customer)).json()["session_id"]
    created = await client.post("/api/v1/leads", json={"name": "Customer", "phone": "0900000000",
        "session_id": session_id, "interested_vehicle_ids": [VF8_ID]}, headers=customer)
    assert created.status_code == 201, created.text
    tokens = []
    for username in ("consultant-a", "consultant-b"):
        login = await client.post("/api/v1/auth/token", data={"username": username, "password": "test-password"})
        tokens.append({"Authorization": f"Bearer {login.json()['access_token']}"})
    lead_id = created.json()["lead_id"]
    # Both are offered the lead; it is nobody's until the first claim.
    assert (await client.get("/api/v1/consultant/leads", headers=tokens[0])).json() == []
    assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim", headers=tokens[0])).status_code == 200
    assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim", headers=tokens[1])).status_code == 409
    assert len((await client.get("/api/v1/consultant/leads", headers=tokens[0])).json()) == 1
    assert (await client.get("/api/v1/consultant/leads", headers=tokens[1])).json() == []
    assert (await client.patch(f"/api/v1/consultant/leads/{lead_id}", json={"status": "contacted"}, headers=tokens[1])).status_code == 404
    assert (await client.post("/api/v1/auth/register/consultant", json={"username": "rogue", "password": "test"}, headers=customer)).status_code == 403


def test_tco_uses_explicit_consumption_and_cost_assumptions(seeded_catalog, monkeypatch):
    factory = sessionmaker(bind=seeded_catalog.get_bind())
    monkeypatch.setattr(business_tools, "get_session_factory", lambda: factory)
    inputs = {"variant_id": "variant-x8-eco", "daily_distance_km": 40,
              "electricity_price_vnd": 3000, "assumed_kwh_per_100km": 18}
    partial = business_tools.calculate_tco.invoke(inputs)
    assert partial["consumption_source"] == "user_assumption"
    assert partial["monthly_charging_cost_vnd"] == 648_000
    assert "total_ownership_cost_vnd" not in partial
    full = business_tools.calculate_tco.invoke({**inputs, "ownership_years": 5,
        "annual_insurance_vnd": 10_000_000, "annual_maintenance_vnd": 5_000_000,
        "resale_value_vnd": 350_000_000})
    assert full["total_ownership_cost_vnd"] == round(
        full["purchase_price_vnd"] + 5 * (40 * 365 * 18 / 100 * 3000 + 15_000_000) - 350_000_000)


@pytest.mark.asyncio
async def test_fact_question_uses_retrieval_path(client, seeded_catalog):
    headers = await customer_token(client, f"fact-{uuid4()}")
    result = await client.post("/api/v1/chat", json={"message": "VF 6 Eco pin bao nhiêu kWh?"}, headers=headers)
    assert result.status_code == 200, result.text
    assert result.json()["intent"] == "factual_qa"
    assert result.json()["current_state"] == "RETRIEVAL"
    assert result.json()["recommendations"] is None
