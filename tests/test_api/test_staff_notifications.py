"""Showroom lead pool: every consultant of the chosen showroom is notified,
the first claim wins, the others see the lead as taken in real time
(customer request 2026-10-13, decision 0002)."""

import asyncio
from uuid import uuid4

import pytest
import pytest_asyncio

from src.models.lead import Lead
from src.models.showroom import Showroom
from src.models.user import User, UserRole
from src.services.auth import create_access_token, get_password_hash
from src.services.realtime import broker, event_stream
from tests.vinfast_catalog import VF8_ECO_ID, VF8_ID


def _user(db, username: str, role: UserRole, **extra) -> User:
    user = User(id=f"u-{uuid4().hex[:10]}", username=username, password_hash=get_password_hash("pw"),
                role=role, active=True, full_name=extra.pop("full_name", None), **extra)
    db.add(user)
    db.commit()
    return user


def _bearer(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': user.username})}"}


@pytest_asyncio.fixture
async def team(client, seeded_catalog, db_session):
    db_session.add_all([
        Showroom(id="sr-long-bien", name="VinFast Long Biên", city="hn", address="Long Biên, Hà Nội"),
        Showroom(id="sr-cau-giay", name="VinFast Cầu Giấy", city="hn", address="Cầu Giấy, Hà Nội"),
    ])
    db_session.commit()
    people = {
        "an": _user(db_session, "tvv-an", UserRole.CONSULTANT, showroom_id="sr-long-bien", city="hn",
                    full_name="Nguyễn Văn An"),
        "binh": _user(db_session, "tvv-binh", UserRole.CONSULTANT, showroom_id="sr-long-bien", city="hn",
                      full_name="Trần Thị Bình"),
        "cuong": _user(db_session, "tvv-cuong", UserRole.CONSULTANT, showroom_id="sr-cau-giay", city="hn"),
        "admin": _user(db_session, "admin-ops", UserRole.ADMIN),
        "customer": _user(db_session, "khach-lb", UserRole.CUSTOMER, city="hn"),
    }
    yield people
    broker.reset()


async def _new_lead(client, customer: User) -> str:
    headers = _bearer(customer)
    session_id = f"session-{uuid4()}"
    assert (await client.put(f"/api/v1/sessions/{session_id}", json={"selected_variant_ids": [VF8_ECO_ID]},
                             headers=headers)).status_code == 200
    created = await client.post("/api/v1/leads", headers=headers, json={
        "name": "Khách Long Biên", "phone": "0900000777", "session_id": session_id,
        "interested_vehicle_ids": [VF8_ID], "showroom_id": "sr-long-bien"})
    assert created.status_code == 201, created.text
    return created.json()["lead_id"]


async def _notices(client, user: User) -> dict:
    response = await client.get("/api/v1/staff/notifications", headers=_bearer(user))
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.asyncio
async def test_new_lead_is_offered_to_the_whole_showroom_team(client, db_session, team):
    lead_id = await _new_lead(client, team["customer"])
    assert db_session.get(Lead, lead_id).consultant_id is None

    for name in ("an", "binh"):
        body = await _notices(client, team[name])
        assert body["unread"] == 1
        [item] = body["items"]
        assert (item["kind"], item["lead_id"], item["state"], item["can_claim"]) == ("lead_pool", lead_id, "open", True)
        assert item["showroom_name"] == "VinFast Long Biên"
        assert item["customer_name"] == "Khách Long Biên"
        assert item["vehicle_names"] and item["vehicle_names"] != [VF8_ID]
        # Contact details stay in the lead until someone owns it.
        assert "phone" not in item
    # Another showroom's consultant is not bothered; a lead the team can take needs no admin.
    assert (await _notices(client, team["cuong"]))["items"] == []
    assert (await _notices(client, team["admin"]))["items"] == []


@pytest.mark.asyncio
async def test_admin_is_told_when_the_showroom_has_no_team(client, db_session, team):
    for name in ("an", "binh"):
        team[name].active = False
    db_session.commit()
    lead_id = await _new_lead(client, team["customer"])
    [item] = (await _notices(client, team["admin"]))["items"]
    assert (item["kind"], item["lead_id"], item["state"], item["can_claim"]) == ("lead_no_team", lead_id, "open", False)
    # Cầu Giấy (same city) was offered the lead; once claimed, the admin notice is resolved.
    assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim", headers=_bearer(team["cuong"]))).status_code == 200
    body = await _notices(client, team["admin"])
    assert body["unread"] == 0
    assert body["items"][0]["state"] == "taken"


@pytest.mark.asyncio
async def test_admin_is_told_about_a_lead_nobody_claimed_in_time(client, db_session, team):
    from datetime import UTC, datetime, timedelta

    lead_id = await _new_lead(client, team["customer"])
    lead = db_session.get(Lead, lead_id)
    lead.created_at = datetime.now(UTC) - timedelta(minutes=31)
    db_session.commit()
    [item] = (await _notices(client, team["admin"]))["items"]
    assert (item["kind"], item["lead_id"]) == ("lead_unclaimed", lead_id)
    # Listing again does not duplicate it.
    assert len((await _notices(client, team["admin"]))["items"]) == 1


@pytest.mark.asyncio
async def test_first_claim_wins_and_the_rest_of_the_team_sees_it_live(client, db_session, team):
    lead_id = await _new_lead(client, team["customer"])
    binh_stream = broker.subscribe(team["binh"].id)

    won = await client.post(f"/api/v1/staff/leads/{lead_id}/claim", headers=_bearer(team["an"]))
    assert won.status_code == 200, won.text
    assert won.json()["consultant_id"] == team["an"].id

    pushed = await asyncio.wait_for(binh_stream.queue.get(), timeout=2)
    assert pushed["type"] == "notification"
    # The rest of the team only learns that the lead was taken, not by whom.
    assert (pushed["item"]["state"], pushed["item"]["owner_name"], pushed["item"]["can_claim"]) == (
        "taken", None, False)
    assert pushed["unread"] == 0

    lost = await client.post(f"/api/v1/staff/leads/{lead_id}/claim", headers=_bearer(team["binh"]))
    assert lost.status_code == 409
    assert lost.json()["detail"] == "Lead đã được tiếp nhận."
    # Claiming again is harmless for the owner.
    assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim", headers=_bearer(team["an"]))).status_code == 200

    [binh_item] = (await _notices(client, team["binh"]))["items"]
    assert binh_item["state"] == "taken"
    [an_item] = (await _notices(client, team["an"]))["items"]
    assert an_item["state"] == "mine"

    an_leads = await client.get("/api/v1/consultant/leads", headers=_bearer(team["an"]))
    assert [lead["lead_id"] for lead in an_leads.json()] == [lead_id]
    assert (await client.get("/api/v1/consultant/leads", headers=_bearer(team["binh"]))).json() == []
    assert (await client.get(f"/api/v1/consultant/leads/{lead_id}/customer",
                             headers=_bearer(team["binh"]))).status_code == 404


@pytest.mark.asyncio
async def test_only_the_offered_team_can_claim(client, team):
    lead_id = await _new_lead(client, team["customer"])
    assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim",
                              headers=_bearer(team["cuong"]))).status_code == 404
    assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim",
                              headers=_bearer(team["admin"]))).status_code == 403
    assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim",
                              headers=_bearer(team["customer"]))).status_code == 403
    assert (await client.post("/api/v1/staff/leads/lead-missing/claim",
                              headers=_bearer(team["an"]))).status_code == 404


@pytest.mark.asyncio
async def test_admin_assignment_closes_the_pool_and_notifies_the_assignee(client, team):
    lead_id = await _new_lead(client, team["customer"])
    assigned = await client.patch(f"/api/v1/admin/leads/{lead_id}/assign", headers=_bearer(team["admin"]),
                                  json={"consultant_id": team["cuong"].id})
    assert assigned.status_code == 200
    [cuong_item] = (await _notices(client, team["cuong"]))["items"]
    assert (cuong_item["kind"], cuong_item["state"]) == ("lead_assigned", "mine")
    [an_item] = (await _notices(client, team["an"]))["items"]
    assert (an_item["state"], an_item["can_claim"]) == ("taken", False)
    assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim",
                              headers=_bearer(team["an"]))).status_code == 409

    # Admins move any lead along the normal transitions.
    moved = await client.patch(f"/api/v1/admin/leads/{lead_id}/status", headers=_bearer(team["admin"]),
                               json={"status": "consulted", "classification": "considering"})
    assert moved.status_code == 200 and moved.json()["status"] == "consulted"
    assert moved.json()["classification"] == "considering"
    skipped = await client.patch(f"/api/v1/admin/leads/{lead_id}/status", headers=_bearer(team["admin"]),
                                 json={"status": "lost"})
    assert skipped.status_code == 409
    assert (await client.patch(f"/api/v1/admin/leads/{lead_id}/status", headers=_bearer(team["an"]),
                               json={"status": "contacted"})).status_code == 403


@pytest.mark.asyncio
async def test_mark_read(client, team):
    await _new_lead(client, team["customer"])
    item_id = (await _notices(client, team["an"]))["items"][0]["id"]
    one = await client.post("/api/v1/staff/notifications/read", headers=_bearer(team["an"]), json={"ids": [item_id]})
    assert one.json() == {"unread": 0}
    everyone = await client.post("/api/v1/staff/notifications/read", headers=_bearer(team["binh"]), json={})
    assert everyone.json() == {"unread": 0}


@pytest.mark.asyncio
async def test_stream_requires_a_staff_token(client, team):
    assert (await client.get("/api/v1/staff/notifications/stream")).status_code == 401
    assert (await client.get("/api/v1/staff/notifications/stream",
                             headers=_bearer(team["customer"]))).status_code == 403


@pytest.mark.asyncio
async def test_event_stream_frames_and_cleanup():
    sub = broker.subscribe("user-x")

    async def connected() -> bool:
        return False

    stream = event_stream(sub, connected, keepalive_s=0.05)
    assert await anext(stream) == 'event: ready\ndata: {"type": "ready"}\n\n'
    assert await anext(stream) == ": keepalive\n\n"
    broker.publish("user-x", {"type": "notification", "item": {"id": "n1"}, "unread": 1})
    frame = await anext(stream)
    assert frame.startswith("event: notification\n") and '"unread": 1' in frame
    await stream.aclose()
    assert broker.subscriber_count("user-x") == 0


async def _pool(client, user: User) -> list[dict]:
    response = await client.get("/api/v1/staff/leads/pool", headers=_bearer(user))
    assert response.status_code == 200, response.text
    return response.json()["items"]


@pytest.mark.asyncio
async def test_waiting_list_shows_every_unclaimed_offer_until_someone_takes_it(client, db_session, team):
    """Customer request 2026-10-14: open leads are listed on the consultant page, not only in the bell."""
    from datetime import UTC, datetime, timedelta

    first = await _new_lead(client, team["customer"])
    second = await _new_lead(client, team["customer"])
    db_session.get(Lead, first).created_at = datetime.now(UTC) - timedelta(minutes=20)
    db_session.commit()

    pool = await _pool(client, team["an"])
    # Longest-waiting first, claimable, with the lead's own creation time.
    assert [item["lead_id"] for item in pool] == [first, second]
    assert all(item["can_claim"] and item["state"] == "open" and item["lead_created_at"] for item in pool)
    assert "phone" not in pool[0]
    # Read notices still wait in the list: reading is not taking.
    assert (await client.post("/api/v1/staff/notifications/read", json={}, headers=_bearer(team["an"]))).status_code == 200
    assert len(await _pool(client, team["an"])) == 2
    # Another showroom's consultant was never offered these.
    assert await _pool(client, team["cuong"]) == []

    assert (await client.post(f"/api/v1/staff/leads/{first}/claim", headers=_bearer(team["binh"]))).status_code == 200
    assert [item["lead_id"] for item in await _pool(client, team["an"])] == [second]
    assert [item["lead_id"] for item in await _pool(client, team["binh"])] == [second]


@pytest.mark.asyncio
async def test_waiting_list_for_admins_holds_leads_that_need_assigning(client, db_session, team):
    for name in ("an", "binh"):
        team[name].active = False
    db_session.commit()
    lead_id = await _new_lead(client, team["customer"])
    [item] = await _pool(client, team["admin"])
    assert (item["lead_id"], item["kind"], item["can_claim"]) == (lead_id, "lead_no_team", False)
    assert (await client.post(f"/api/v1/staff/leads/{lead_id}/claim", headers=_bearer(team["cuong"]))).status_code == 200
    assert await _pool(client, team["admin"]) == []
