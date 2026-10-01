from uuid import uuid4

import pytest
import pytest_asyncio
from sqlalchemy import select

from src.models.lead import Lead, LeadVehicle
from src.models.user import User, UserRole
from src.services.auth import create_access_token, get_password_hash
from tests.vinfast_catalog import VF5_ID, VF6_ID, VF8_ECO_ID, VF8_ID


@pytest_asyncio.fixture(autouse=True)
async def auth_context(client, db_session):
    db_session.add_all([
        User(id="legacy-customer", username="legacy-customer", password_hash=get_password_hash("test"), role=UserRole.CUSTOMER),
        User(id="legacy-consultant", username="legacy-consultant", password_hash=get_password_hash("test"), role=UserRole.CONSULTANT),
    ])
    db_session.commit()
    client.headers["Authorization"] = f"Bearer {create_access_token({'sub': 'legacy-customer'})}"
    return {"Authorization": f"Bearer {create_access_token({'sub': 'legacy-consultant'})}"}


async def _create_session(client, session_id: str) -> None:
    response = await client.put(
        f"/api/v1/sessions/{session_id}",
        json={"selected_variant_ids": [VF8_ECO_ID]},
    )
    assert response.status_code == 200


@pytest.mark.asyncio
async def test_create_list_and_update_lead_persists(client, seeded_catalog, db_session, auth_context):
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    payload = {
        "name": "Nguyen Van Demo",
        "phone": "0900000101",
        "session_id": session_id,
        "interested_vehicle_ids": [VF8_ID, VF5_ID],
    }

    created = await client.post("/api/v1/leads", json=payload)

    assert created.status_code == 201
    lead = created.json()
    assert lead["status"] == "new"
    assert lead["interested_vehicle_ids"] == payload["interested_vehicle_ids"]
    persisted = db_session.get(Lead, lead["lead_id"])
    assert persisted is not None
    assert persisted.phone == payload["phone"]
    assert set(db_session.scalars(select(LeadVehicle.vehicle_id))) == set(payload["interested_vehicle_ids"])

    listed = await client.get("/api/v1/consultant/leads", headers=auth_context)
    assert listed.status_code == 200
    assert lead["lead_id"] in {item["lead_id"] for item in listed.json()}

    contacted = await client.patch(f"/api/v1/consultant/leads/{lead['lead_id']}", json={"status": "contacted"}, headers=auth_context)
    assert contacted.status_code == 200
    assert contacted.json()["status"] == "contacted"
    assert contacted.json()["updated_at"] > lead["updated_at"]
    db_session.expire_all()
    assert db_session.get(Lead, lead["lead_id"]).status == "contacted"

    scheduled = await client.patch(f"/api/v1/consultant/leads/{lead['lead_id']}", json={"status": "scheduled"}, headers=auth_context)
    assert scheduled.status_code == 200
    # Legacy "scheduled" lead status normalizes to the canonical QUALIFIED
    # stage (test-drive scheduling lives on test_drive_requests now).
    assert scheduled.json()["status"] == "qualified"
    db_session.expire_all()
    assert db_session.get(Lead, lead["lead_id"]).status == "qualified"


@pytest.mark.asyncio
async def test_lead_status_filter_returns_matching_leads(client, seeded_catalog, auth_context):
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    created = await client.post(
        "/api/v1/leads",
        json={
            "name": "Tran Thi Demo",
            "phone": "0900000102",
            "session_id": session_id,
            "interested_vehicle_ids": [VF6_ID],
        },
    )
    lead_id = created.json()["lead_id"]
    await client.patch(f"/api/v1/consultant/leads/{lead_id}", json={"status": "contacted"}, headers=auth_context)

    filtered = await client.get("/api/v1/consultant/leads", params={"status": "contacted"}, headers=auth_context)

    assert filtered.status_code == 200
    assert [item["lead_id"] for item in filtered.json()] == [lead_id]


@pytest.mark.asyncio
async def test_create_lead_rejects_unknown_session(client, seeded_catalog):
    response = await client.post(
        "/api/v1/leads",
        json={
            "name": "Unknown Session",
            "phone": "0900000103",
            "session_id": "session-missing",
            "interested_vehicle_ids": [VF5_ID],
        },
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_create_lead_rejects_unknown_vehicle(client, seeded_catalog):
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)

    response = await client.post(
        "/api/v1/leads",
        json={
            "name": "Unknown Vehicle",
            "phone": "0900000104",
            "session_id": session_id,
            "interested_vehicle_ids": ["model-not-found"],
        },
    )

    assert response.status_code == 422
    assert "model-not-found" in response.json()["detail"]


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["done", "closed", "NEW"])
async def test_update_lead_rejects_invalid_status(client, status, auth_context):
    response = await client.patch("/api/v1/consultant/leads/lead-any", json={"status": status}, headers=auth_context)

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_update_unknown_lead_returns_404(client, auth_context):
    response = await client.patch("/api/v1/consultant/leads/lead-not-found", json={"status": "contacted"}, headers=auth_context)

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_create_lead_validates_required_fields_and_vehicle_id_uniqueness(client, seeded_catalog, db_session):
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    invalid_payloads = [
        {"name": "", "phone": "0900000105", "session_id": session_id, "interested_vehicle_ids": ["x"]},
        {"name": "Demo", "phone": "", "session_id": session_id, "interested_vehicle_ids": ["x"]},
        {"name": "Demo", "phone": "1", "session_id": session_id, "interested_vehicle_ids": []},
        {
            "name": "Demo",
            "phone": "1",
            "session_id": session_id,
            "interested_vehicle_ids": [VF5_ID, VF5_ID],
        },
    ]

    responses = [await client.post("/api/v1/leads", json=payload) for payload in invalid_payloads]

    assert all(response.status_code == 422 for response in responses)
    assert db_session.scalar(select(Lead)) is None


def test_lead_routes_are_in_openapi():
    from src.main import app

    schema = app.openapi()
    assert "post" in schema["paths"]["/api/v1/leads"]
    assert "get" in schema["paths"]["/api/v1/consultant/leads"]
    assert "patch" in schema["paths"]["/api/v1/consultant/leads/{lead_id}"]


@pytest.mark.asyncio
async def test_consultant_api_requires_consultant_role(client, auth_context):
    assert (await client.get("/api/v1/consultant/leads")).status_code == 403
    assert (await client.get("/api/v1/consultant/leads", headers=auth_context)).status_code == 200


@pytest.mark.asyncio
async def test_lead_requires_customer_and_session_owner(client, seeded_catalog, db_session, auth_context):
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    payload = {"name": "Owner Demo", "phone": "0900000110", "session_id": session_id,
               "interested_vehicle_ids": [VF8_ID]}
    consultant_create = await client.post("/api/v1/leads", json=payload, headers=auth_context)
    assert consultant_create.status_code == 403

    other = User(id="other-customer", username="other-customer", password_hash=get_password_hash("test"),
                 role=UserRole.CUSTOMER)
    db_session.add(other)
    db_session.commit()
    other_headers = {"Authorization": f"Bearer {create_access_token({'sub': other.id})}"}
    unowned_create = await client.post("/api/v1/leads", json=payload, headers=other_headers)
    assert unowned_create.status_code == 403
    assert db_session.scalar(select(Lead)) is None


@pytest.mark.asyncio
async def test_only_assigned_consultant_can_list_or_update(client, seeded_catalog, db_session, auth_context):
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    created = await client.post("/api/v1/leads", json={"name": "Assignment Demo", "phone": "0900000111",
        "session_id": session_id, "interested_vehicle_ids": [VF8_ID]})
    assert created.status_code == 201
    lead_id = created.json()["lead_id"]
    other = User(id="other-consultant", username="other-consultant", password_hash=get_password_hash("test"),
                 role=UserRole.CONSULTANT)
    db_session.add(other)
    db_session.commit()
    other_headers = {"Authorization": f"Bearer {create_access_token({'sub': other.id})}"}
    assert (await client.get("/api/v1/consultant/leads", headers=other_headers)).json() == []
    assert (await client.patch(f"/api/v1/consultant/leads/{lead_id}", json={"status": "contacted"},
                               headers=other_headers)).status_code == 404
    assert (await client.patch(f"/api/v1/consultant/leads/{lead_id}", json={"status": "contacted"})).status_code == 403
    db_session.expire_all()
    assert db_session.get(Lead, lead_id).status == "new"
