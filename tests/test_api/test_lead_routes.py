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


async def _claim(client, lead_id: str, headers: dict) -> None:
    """New leads wait in the showroom pool until a consultant claims them (decision 0002)."""
    response = await client.post(f"/api/v1/staff/leads/{lead_id}/claim", headers=headers)
    assert response.status_code == 200, response.text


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
    assert persisted.consultant_id is None

    await _claim(client, lead["lead_id"], auth_context)
    listed = await client.get("/api/v1/consultant/leads", headers=auth_context)
    assert listed.status_code == 200
    assert lead["lead_id"] in {item["lead_id"] for item in listed.json()}

    db_session.expire_all()
    # Claiming is the "Đã nhận" stage.
    assert db_session.get(Lead, lead["lead_id"]).status == "claimed"
    url = f"/api/v1/consultant/leads/{lead['lead_id']}"

    unclassified = await client.patch(url, json={"status": "consulted"}, headers=auth_context)
    assert unclassified.status_code == 409
    consulted = await client.patch(url, json={"status": "consulted", "classification": "hot",
                                              "consultation_note": "  Muốn lái thử cuối tuần  "}, headers=auth_context)
    assert consulted.status_code == 200, consulted.text
    body = consulted.json()
    assert body["status"] == "consulted"
    assert body["classification"] == "hot"
    assert body["consultation_note"] == "Muốn lái thử cuối tuần"
    assert body["consulted_at"] is not None
    assert body["updated_at"] > lead["updated_at"]

    # "Test drive arranged" is read from the lead's drives (none here), not asked at close.
    completed = await client.patch(url, json={"status": "completed", "test_drive_confirmed": True}, headers=auth_context)
    assert completed.status_code == 200, completed.text
    assert completed.json()["status"] == "completed"
    assert completed.json()["test_drive_confirmed"] is False
    db_session.expire_all()
    persisted = db_session.get(Lead, lead["lead_id"])
    assert persisted.status == "completed" and persisted.closed_at is not None
    # A closed lead stays closed, and nothing on it can be edited any more.
    reopened = await client.patch(url, json={"status": "claimed"}, headers=auth_context)
    assert reopened.status_code == 409
    edited = await client.patch(url, json={"status": "completed", "classification": "considering"}, headers=auth_context)
    assert edited.status_code == 409


@pytest.mark.asyncio
async def test_legacy_status_values_are_read_as_consultation_stages(client, seeded_catalog, db_session, auth_context):
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    created = await client.post("/api/v1/leads", json={"name": "Legacy Client", "phone": "0900000133",
                                                       "session_id": session_id, "interested_vehicle_ids": [VF6_ID]})
    lead_id = created.json()["lead_id"]
    await _claim(client, lead_id, auth_context)
    # Older clients still send "contacted"; it means the call happened (consulted).
    legacy = await client.patch(f"/api/v1/consultant/leads/{lead_id}",
                                json={"status": "contacted", "classification": "considering"}, headers=auth_context)
    assert legacy.status_code == 200, legacy.text
    assert legacy.json()["status"] == "consulted"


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
    await _claim(client, lead_id, auth_context)
    filtered = await client.get("/api/v1/consultant/leads", params={"status": "claimed"}, headers=auth_context)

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


@pytest.mark.asyncio
async def test_test_drive_validates_contact_schedule_and_forwards_email(client, seeded_catalog, db_session):
    from datetime import date, timedelta

    from src.models.lead import Lead

    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    base = {"name": "Nguyen Van Demo", "phone": "090 000 0107", "session_id": session_id,
            "variant_id": VF8_ECO_ID, "requested_date": (date.today() + timedelta(days=30)).isoformat(),
            "idempotency_key": f"drive-{uuid4()}"}
    ok = await client.post("/api/v1/test-drive-requests", json={**base, "email": "Demo@Example.com"})
    assert ok.status_code == 201, ok.text
    persisted = db_session.get(Lead, ok.json()["lead_id"])
    assert persisted is not None and persisted.email == "demo@example.com"
    assert persisted.phone == "0900000107"

    bad_payloads = [
        {**base, "name": "X"},
        {**base, "name": "   "},
        {**base, "phone": "12345"},
        {**base, "phone": "0900ABCDEF"},
        {**base, "email": "not-an-email"},
        {**base, "requested_date": (date.today() - timedelta(days=1)).isoformat()},
        {**base, "requested_date": "2035-01-01"},
        {**base, "variant_id": "variant-does-not-exist"},
    ]
    for payload in bad_payloads:
        response = await client.post("/api/v1/test-drive-requests",
                                     json={**payload, "idempotency_key": f"drive-{uuid4()}"})
        assert response.status_code in (404, 422), payload


@pytest.mark.asyncio
async def test_consultant_test_drive_queue_lists_and_clears_on_schedule(client, seeded_catalog, auth_context):
    from datetime import date, timedelta

    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    drive = await client.post("/api/v1/test-drive-requests", json={
        "name": "Queue Demo", "phone": "0900000108", "session_id": session_id,
        "variant_id": VF8_ECO_ID, "requested_date": (date.today() + timedelta(days=7)).isoformat(),
        "idempotency_key": f"drive-{uuid4()}"})
    assert drive.status_code == 201, drive.text
    drive_id = drive.json()["id"]
    await _claim(client, drive.json()["lead_id"], auth_context)

    queued = await client.get("/api/v1/consultant/leads/test-drives", headers=auth_context)
    assert queued.status_code == 200, queued.text
    items = queued.json()
    assert len(items) == 1
    assert items[0]["id"] == drive_id
    assert items[0]["status"] == "requested"
    assert items[0]["customer_name"] == "Queue Demo"
    assert items[0]["variant_id"] == VF8_ECO_ID

    scheduled = await client.post(f"/api/v1/consultant/leads/test-drives/{drive_id}/schedule", headers=auth_context)
    assert scheduled.status_code == 200
    assert (await client.get("/api/v1/consultant/leads/test-drives", headers=auth_context)).json() == []
    filtered = await client.get("/api/v1/consultant/leads/test-drives",
                                params={"status": "scheduled"}, headers=auth_context)
    assert [item["id"] for item in filtered.json()] == [drive_id]

    metrics = await client.get("/api/v1/consultant/analytics/conversion", headers=auth_context)
    assert metrics.status_code == 200
    assert metrics.json()["drives_by_status"]["requested"] == 0
    assert metrics.json()["drives_by_status"]["scheduled"] == 1
    assert any(v["vehicle_id"] == VF8_ID for v in metrics.json()["top_vehicles"])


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


@pytest.mark.asyncio
async def test_consultant_trend_counts_own_leads_per_day(client, seeded_catalog, db_session, auth_context):
    from datetime import UTC, datetime, timedelta

    from src.models.lead import TestDriveRequest
    from src.models.session import SessionStateRecord

    other = User(id="trend-other", username="trend-other", password_hash=get_password_hash("test"),
                 role=UserRole.CONSULTANT)
    db_session.add(other)
    now = datetime.now(UTC)
    for lead_id, owner, days_ago in [("trend-1", "legacy-consultant", 0), ("trend-2", "legacy-consultant", 0),
                                     ("trend-3", "legacy-consultant", 3), ("trend-4", "trend-other", 0),
                                     ("trend-old", "legacy-consultant", 40)]:
        db_session.add(SessionStateRecord(session_id=f"s-{lead_id}"))
        db_session.flush()
        db_session.add(Lead(lead_id=lead_id, name="Trend", phone="0900000199", session_id=f"s-{lead_id}",
                            consultant_id=owner, interested_vehicle_ids=[VF8_ID], status="new",
                            created_at=now - timedelta(days=days_ago)))
    db_session.flush()
    db_session.add(TestDriveRequest(id="trend-drive", lead_id="trend-1", variant_id=VF8_ECO_ID,
                                    requested_date=now.date() + timedelta(days=2), status="requested"))
    db_session.commit()

    response = await client.get("/api/v1/consultant/analytics/trend", params={"days": 7}, headers=auth_context)
    assert response.status_code == 200, response.text
    rows = response.json()
    assert len(rows) == 7
    assert rows == sorted(rows, key=lambda row: row["date"])
    # Only this consultant's leads, bucketed by day; the 40-day-old lead is out of range.
    assert sum(row["leads"] for row in rows) == 3
    assert sum(row["test_drives"] for row in rows) == 1
    assert rows[-1]["leads"] == 2
    assert all(row["leads"] == 0 for row in rows[:3])

    assert (await client.get("/api/v1/consultant/analytics/trend", params={"days": 3},
                             headers=auth_context)).status_code == 422
    assert (await client.get("/api/v1/consultant/analytics/trend")).status_code == 403


@pytest.mark.asyncio
async def test_lead_keeps_customer_trim_and_note_for_consultant(client, seeded_catalog, db_session):
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    payload = {"name": "Khach Chon Ban", "phone": "0900000131", "session_id": session_id,
               "interested_vehicle_ids": [VF8_ID], "variant_id": VF8_ECO_ID, "note": "  Hỏi về trả góp  "}

    created = await client.post("/api/v1/leads", json=payload)

    assert created.status_code == 201, created.text
    context = db_session.get(Lead, created.json()["lead_id"]).handoff_context
    assert context["customer_variant_id"] == VF8_ECO_ID
    assert context["customer_note"] == "Hỏi về trả góp"


@pytest.mark.asyncio
async def test_lead_rejects_trim_of_another_model(client, seeded_catalog, db_session):
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    payload = {"name": "Khach Chon Sai", "phone": "0900000132", "session_id": session_id,
               "interested_vehicle_ids": [VF5_ID], "variant_id": VF8_ECO_ID}

    created = await client.post("/api/v1/leads", json=payload)

    assert created.status_code in (404, 422)
    assert db_session.scalar(select(Lead).where(Lead.phone == "0900000132")) is None


@pytest.mark.asyncio
async def test_test_drive_refuses_a_slot_that_has_already_started_today(client, seeded_catalog, monkeypatch):
    """Customer request 2026-10-14: at 14:00 the 10:00-12:00 (and 13:30) slot can no longer be booked for today."""
    from datetime import datetime, timedelta

    from src.models import lead_schemas

    two_pm = datetime(2026, 10, 14, 14, 0, tzinfo=lead_schemas.SHOWROOM_TZ)
    monkeypatch.setattr(lead_schemas, "showroom_now", lambda: two_pm)
    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    base = {"name": "Khach Gio Cu", "phone": "0900000188", "session_id": session_id, "variant_id": VF8_ECO_ID}

    async def book(day, slot):
        return await client.post("/api/v1/test-drive-requests", json={
            **base, "requested_date": day.isoformat(), "preferred_time": slot, "idempotency_key": f"drive-{uuid4()}"})

    today = two_pm.date()
    for started in ("08:00-10:00", "10:00-12:00", "13:30-15:30"):
        refused = await book(today, started)
        assert refused.status_code == 422, (started, refused.text)
    assert (await book(today, "15:30-17:30")).status_code == 201
    # The same early slot stays open on any later day.
    assert (await book(today + timedelta(days=1), "10:00-12:00")).status_code == 201


@pytest.mark.asyncio
async def test_overlapping_test_drives_are_both_accepted_and_confirmed(client, seeded_catalog, db_session, auth_context):
    """Customer decision 2026-10-14: two bookings of the same model, day and slot may coexist."""
    from datetime import date, timedelta

    from src.models.lead import TestDriveRequest

    day = (date.today() + timedelta(days=5)).isoformat()
    drives = []
    for index in range(2):
        session_id = f"session-{uuid4()}"
        await _create_session(client, session_id)
        drive = await client.post("/api/v1/test-drive-requests", json={
            "name": f"Trung Lich {index}", "phone": f"090000014{index}", "session_id": session_id,
            "variant_id": VF8_ECO_ID, "requested_date": day, "preferred_time": "10:00-12:00",
            "idempotency_key": f"drive-{uuid4()}"})
        assert drive.status_code == 201, drive.text
        await _claim(client, drive.json()["lead_id"], auth_context)
        drives.append(drive.json())

    for drive in drives:
        confirmed = await client.post(f"/api/v1/consultant/leads/test-drives/{drive['id']}/schedule", headers=auth_context)
        assert confirmed.status_code == 200, confirmed.text
    db_session.expire_all()
    stored = [db_session.get(TestDriveRequest, d["id"]) for d in drives]
    assert [d.status for d in stored] == ["scheduled", "scheduled"]
    assert stored[0].requested_date == stored[1].requested_date
    # Confirming the drive records "test drive arranged" on each lead.
    assert all(db_session.get(Lead, d["lead_id"]).test_drive_confirmed for d in drives)


@pytest.mark.asyncio
async def test_closing_is_the_last_step_after_every_test_drive(client, seeded_catalog, db_session, auth_context):
    """Customer request 2026-10-14: no "test drive?" question at close; the drive list decides,
    the lead closes only once its drives are done or cancelled, and a closed lead is read-only."""
    from datetime import date, timedelta

    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)

    async def book() -> dict:
        drive = await client.post("/api/v1/test-drive-requests", json={
            "name": "Khach Dong Lead", "phone": "0900000199", "session_id": session_id, "variant_id": VF8_ECO_ID,
            "requested_date": (date.today() + timedelta(days=3)).isoformat(), "preferred_time": "10:00-12:00",
            "idempotency_key": f"drive-{uuid4()}"})
        assert drive.status_code == 201, drive.text
        return drive.json()

    first = await book()
    lead_id = first["lead_id"]
    await _claim(client, lead_id, auth_context)
    url = f"/api/v1/consultant/leads/{lead_id}"
    drives = "/api/v1/consultant/leads/test-drives"
    assert (await client.patch(url, json={"status": "consulted", "classification": "hot"}, headers=auth_context)).status_code == 200

    # A drive still waiting for confirmation blocks closing.
    blocked = await client.patch(url, json={"status": "completed"}, headers=auth_context)
    assert blocked.status_code == 409
    assert "lịch lái thử" in blocked.json()["detail"]
    assert (await client.post(f"{drives}/{first['id']}/schedule", headers=auth_context)).status_code == 200
    # Confirmed but not yet driven still blocks.
    assert (await client.patch(url, json={"status": "completed"}, headers=auth_context)).status_code == 409
    done = await client.patch(f"{drives}/{first['id']}", json={"status": "completed"}, headers=auth_context)
    assert done.status_code == 200, done.text

    closed = await client.patch(url, json={"status": "completed", "test_drive_confirmed": False}, headers=auth_context)
    assert closed.status_code == 200, closed.text
    assert closed.json()["test_drive_confirmed"] is True

    # Read-only afterwards: no drive change, no review.
    assert (await client.patch(f"{drives}/{first['id']}", json={"status": "cancelled"}, headers=auth_context)).status_code == 409
    review = await client.patch(f"{url}/review", json={"status": "approved"}, headers=auth_context)
    assert review.status_code in (404, 409)
    # A new booking from the same customer starts a new lead instead of reopening this one.
    again = await client.post("/api/v1/test-drive-requests", json={
        "name": "Khach Dong Lead", "phone": "0900000199", "session_id": session_id, "variant_id": VF8_ECO_ID,
        "lead_id": lead_id, "requested_date": (date.today() + timedelta(days=5)).isoformat(),
        "idempotency_key": f"drive-{uuid4()}"})
    assert again.status_code == 201, again.text
    assert again.json()["lead_id"] != lead_id
    db_session.expire_all()
    assert db_session.get(Lead, lead_id).status == "completed"


@pytest.mark.asyncio
async def test_a_lead_whose_drive_was_cancelled_closes_without_a_test_drive(client, seeded_catalog, auth_context):
    from datetime import date, timedelta

    session_id = f"session-{uuid4()}"
    await _create_session(client, session_id)
    drive = (await client.post("/api/v1/test-drive-requests", json={
        "name": "Khach Huy Lich", "phone": "0900000198", "session_id": session_id, "variant_id": VF8_ECO_ID,
        "requested_date": (date.today() + timedelta(days=3)).isoformat(), "idempotency_key": f"drive-{uuid4()}"})).json()
    await _claim(client, drive["lead_id"], auth_context)
    url = f"/api/v1/consultant/leads/{drive['lead_id']}"
    # "Không liên hệ được" closes the lead too, so the open drive must be settled first.
    blocked = await client.patch(url, json={"status": "lost"}, headers=auth_context)
    assert blocked.status_code == 409 and "lịch lái thử" in blocked.json()["detail"]
    assert (await client.patch(f"/api/v1/consultant/leads/test-drives/{drive['id']}", json={"status": "cancelled"},
                               headers=auth_context)).status_code == 200
    lost = await client.patch(url, json={"status": "lost"}, headers=auth_context)
    assert lost.status_code == 200, lost.text
    assert lost.json()["test_drive_confirmed"] is False


@pytest.mark.asyncio
async def test_only_the_assistant_marks_a_lead_as_ai_made(client, seeded_catalog, db_session):
    """Customer request 2026-10-14: AI-made leads ("chat", set by the assistant in respond_node)
    stand apart from forms sent after a chat."""
    async def create(source):
        session_id = f"session-{uuid4()}"
        await _create_session(client, session_id)
        response = await client.post("/api/v1/leads", json={
            "name": "Khach Nguon", "phone": "0900000197", "session_id": session_id,
            "interested_vehicle_ids": [VF8_ID], **({"source": source} if source else {})})
        assert response.status_code == 201, response.text
        return response.json()["source"]

    # The customer's own form: never "chat", even from an older client that still sends it.
    assert await create("chat_form") == "chat_form"
    assert await create("chat") == "chat_form"
    assert await create(None) == "contact"
    assert await create("test_drive") == "contact"
