"""Portal-scoped login, customer contact registration, showroom lead routing,
and role separation inside the merged staff portal (feedback 2026-10-12)."""

from datetime import date, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select

from src.models.lead import Lead
from src.models.notification import StaffNotification
from src.models.showroom import Showroom
from src.models.user import User, UserRole
from src.services.auth import create_access_token, get_password_hash
from src.services.lead_routing import route_lead
from tests.vinfast_catalog import VF8_ECO_ID

PASSWORD = "strong-test-password"


def _user(db, username: str, role: UserRole, **extra) -> User:
    user = User(id=f"u-{uuid4().hex[:10]}", username=username, password_hash=get_password_hash(PASSWORD),
                role=role, active=True, **extra)
    db.add(user)
    db.commit()
    return user


def _bearer(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': user.username})}"}


@pytest.fixture
def showrooms(db_session):
    rows = [
        Showroom(id="sr-hcm-a", name="HCM A", city="hcm", address="1 HCM"),
        Showroom(id="sr-hcm-b", name="HCM B", city="hcm", address="2 HCM"),
        Showroom(id="sr-hn-a", name="HN A", city="hn", address="1 HN"),
    ]
    db_session.add_all(rows)
    db_session.commit()
    return rows


async def _login(client, username: str, password: str = PASSWORD, **params):
    return await client.post("/api/v1/auth/token", data={"username": username, "password": password},
                             params=params)


@pytest.mark.asyncio
async def test_each_role_signs_in_only_through_its_portal(client, db_session):
    _user(db_session, "cust-1", UserRole.CUSTOMER)
    _user(db_session, "tvv-1", UserRole.CONSULTANT)
    _user(db_session, "admin-1", UserRole.ADMIN)

    assert (await _login(client, "cust-1", portal="customer")).status_code == 200
    assert (await _login(client, "admin-1", portal="customer")).status_code == 403
    assert (await _login(client, "tvv-1", portal="customer")).status_code == 403

    assert (await _login(client, "cust-1", portal="staff")).status_code == 403
    assert (await _login(client, "tvv-1", portal="staff", role="consultant")).status_code == 200
    assert (await _login(client, "admin-1", portal="staff", role="admin")).status_code == 200
    # Older clients that still send a role tab: a mismatch is refused.
    assert (await _login(client, "admin-1", portal="staff", role="consultant")).status_code == 403
    assert (await _login(client, "tvv-1", portal="staff", role="admin")).status_code == 403
    # A wrong password never reveals the role mismatch.
    assert (await _login(client, "admin-1", "wrong-password", portal="customer")).status_code == 401


@pytest.mark.asyncio
async def test_staff_sign_in_needs_no_role_choice(client, db_session):
    _user(db_session, "tvv-one", UserRole.CONSULTANT)
    _user(db_session, "admin-one", UserRole.ADMIN)
    _user(db_session, "cust-one", UserRole.CUSTOMER)
    # One staff sign-in: the account's own role decides what the portal shows.
    assert (await _login(client, "tvv-one", portal="staff")).json()["role"] == "consultant"
    assert (await _login(client, "admin-one", portal="staff")).json()["role"] == "admin"
    assert (await _login(client, "cust-one", portal="staff")).status_code == 403


@pytest.mark.asyncio
async def test_registration_stores_contact_data_and_rejects_bad_input(client, db_session):
    base = {"username": f"reg-{uuid4().hex[:6]}", "password": PASSWORD, "password_confirm": PASSWORD,
            "full_name": "  Nguyễn   Văn A ", "phone": "090 000 0999", "email": "A@Example.com", "city": "hn"}
    created = await client.post("/api/v1/auth/register/customer", json=base)
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["full_name"] == "Nguyễn Văn A"
    assert body["phone"] == "0900000999"
    assert body["email"] == "a@example.com"
    assert body["city"] == "hn"

    mismatch = await client.post("/api/v1/auth/register/customer",
                                 json={**base, "username": "other-1", "password_confirm": "different-password"})
    assert mismatch.status_code == 422
    dup_phone = await client.post("/api/v1/auth/register/customer",
                                  json={**base, "username": "other-2", "email": "b@example.com"})
    assert dup_phone.status_code == 400
    dup_email = await client.post("/api/v1/auth/register/customer",
                                  json={**base, "username": "other-3", "phone": "0900000998"})
    assert dup_email.status_code == 400
    bad_phone = await client.post("/api/v1/auth/register/customer",
                                  json={**base, "username": "other-4", "phone": "12345", "email": "c@example.com"})
    assert bad_phone.status_code == 422

    # E-mail or phone work as sign-in identifiers; /auth/me returns the profile.
    login = await _login(client, "a@example.com", portal="customer")
    assert login.status_code == 200
    me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {login.json()['access_token']}"})
    assert me.json()["phone"] == "0900000999"
    assert (await _login(client, "0900000999", portal="customer")).status_code == 200


@pytest.mark.asyncio
async def test_customer_updates_own_contact_profile(client, db_session):
    customer = _user(db_session, "cust-edit", UserRole.CUSTOMER)
    updated = await client.patch("/api/v1/auth/me", headers=_bearer(customer),
                                 json={"full_name": "Trần Thị B", "phone": "0911222333", "city": "hcm"})
    assert updated.status_code == 200, updated.text
    assert updated.json()["full_name"] == "Trần Thị B"
    staff = _user(db_session, "tvv-edit", UserRole.CONSULTANT)
    assert (await client.patch("/api/v1/auth/me", headers=_bearer(staff), json={"full_name": "X Y"})).status_code == 403


def test_routing_offers_the_showroom_team_then_city_then_everyone(db_session, showrooms):
    first = _user(db_session, "tvv-first", UserRole.CONSULTANT, showroom_id="sr-hcm-a", city="hcm")
    second = _user(db_session, "tvv-second", UserRole.CONSULTANT, showroom_id="sr-hcm-a", city="hcm")
    other_city = _user(db_session, "tvv-hn", UserRole.CONSULTANT, showroom_id="sr-hn-a", city="hn")
    _user(db_session, "tvv-off", UserRole.CONSULTANT, showroom_id="sr-hcm-a", city="hcm").active = False
    db_session.commit()

    decision = route_lead(db_session, showroom_id="sr-hcm-a")
    assert decision.reason == "showroom"
    assert set(decision.consultant_ids) == {first.id, second.id}

    # Showroom without a consultant falls back to its city, never to another city.
    fallback = route_lead(db_session, showroom_id="sr-hcm-b")
    assert fallback.reason == "city" and set(fallback.consultant_ids) == {first.id, second.id}
    assert fallback.showroom_id == "sr-hcm-b"

    assert route_lead(db_session, city="hn").consultant_ids == (other_city.id,)
    everyone = route_lead(db_session)
    assert everyone.reason == "global" and set(everyone.consultant_ids) == {first.id, second.id, other_city.id}


@pytest.mark.asyncio
async def test_test_drive_lead_goes_to_the_chosen_showroom_team(client, seeded_catalog, db_session, showrooms):
    _user(db_session, "tvv-hcm", UserRole.CONSULTANT, showroom_id="sr-hcm-a", city="hcm")
    hn = _user(db_session, "tvv-hn2", UserRole.CONSULTANT, showroom_id="sr-hn-a", city="hn")
    customer = _user(db_session, "cust-drive", UserRole.CUSTOMER, city="hcm")
    headers = _bearer(customer)
    session_id = f"session-{uuid4()}"
    assert (await client.put(f"/api/v1/sessions/{session_id}", json={"selected_variant_ids": [VF8_ECO_ID]},
                             headers=headers)).status_code == 200

    drive = await client.post("/api/v1/test-drive-requests", headers=headers, json={
        "name": "Khách Lái Thử", "phone": "0900000555", "session_id": session_id, "variant_id": VF8_ECO_ID,
        "requested_date": (date.today() + timedelta(days=2)).isoformat(), "showroom_id": "sr-hn-a",
        "preferred_time": "08:00-10:00", "idempotency_key": f"drive-{uuid4()}"})
    assert drive.status_code == 201, drive.text
    assert drive.json()["showroom_id"] == "sr-hn-a"
    lead = db_session.get(Lead, drive.json()["lead_id"])
    # Chosen showroom wins over the customer's home city; the lead waits for a claim.
    assert (lead.consultant_id, lead.showroom_id, lead.assignment_reason, lead.source) == (
        None, "sr-hn-a", "showroom", "test_drive")
    offered = {n.user_id for n in db_session.scalars(
        select(StaffNotification).where(StaffNotification.lead_id == lead.lead_id,
                                        StaffNotification.kind == "lead_pool"))}
    assert offered == {hn.id}

    unknown = await client.post("/api/v1/test-drive-requests", headers=headers, json={
        "name": "Khách Lái Thử", "phone": "0900000555", "session_id": session_id, "variant_id": VF8_ECO_ID,
        "requested_date": (date.today() + timedelta(days=2)).isoformat(), "showroom_id": "sr-nowhere",
        "idempotency_key": f"drive-{uuid4()}"})
    assert unknown.status_code == 422

    mine = await client.get("/api/v1/leads/mine", headers=headers)
    assert mine.json()[0]["showroom_name"] == "HN A"


@pytest.mark.asyncio
async def test_booking_saves_the_chosen_area_on_a_profile_without_one(client, seeded_catalog, db_session, showrooms):
    _user(db_session, "tvv-hn3", UserRole.CONSULTANT, showroom_id="sr-hn-a", city="hn")
    fresh = _user(db_session, "cust-noarea", UserRole.CUSTOMER)
    settled = _user(db_session, "cust-hcm", UserRole.CUSTOMER, city="hcm")
    for customer in (fresh, settled):
        headers = _bearer(customer)
        session_id = f"session-{uuid4()}"
        assert (await client.put(f"/api/v1/sessions/{session_id}", json={"selected_variant_ids": [VF8_ECO_ID]},
                                 headers=headers)).status_code == 200
        drive = await client.post("/api/v1/test-drive-requests", headers=headers, json={
            "name": "Khách Lái Thử", "phone": "0900000556", "session_id": session_id, "variant_id": VF8_ECO_ID,
            "requested_date": (date.today() + timedelta(days=2)).isoformat(), "showroom_id": "sr-hn-a",
            "idempotency_key": f"drive-{uuid4()}"})
        assert drive.status_code == 201, drive.text
    db_session.expire_all()
    # No area yet: the booked showroom's city is kept; an area already saved is never overwritten.
    assert (db_session.get(User, fresh.id).city, db_session.get(User, settled.id).city) == ("hn", "hcm")
    assert (await client.get("/api/v1/auth/me", headers=_bearer(fresh))).json()["city"] == "hn"


@pytest.mark.asyncio
async def test_staff_portal_keeps_admin_features_admin_only(client, seeded_catalog, db_session, showrooms):
    consultant = _user(db_session, "tvv-scope", UserRole.CONSULTANT, showroom_id="sr-hcm-a")
    admin = _user(db_session, "admin-scope", UserRole.ADMIN)
    db_session.add(Lead(lead_id="lead-scope", name="Y", phone="0900000002", session_id="s-scope",
                        status="new", interested_vehicle_ids=[], consultant_id=None, showroom_id="sr-hcm-a"))
    db_session.commit()

    for path in ("/api/v1/admin/leads", "/api/v1/admin/consultants", "/api/v1/admin/showrooms",
                 "/api/v1/admin/customers", "/api/v1/admin/test-drives", "/api/v1/admin/analytics/overview",
                 "/api/v1/admin/analytics/vehicles"):
        assert (await client.get(path, headers=_bearer(consultant))).status_code == 403, path
        assert (await client.get(path, headers=_bearer(admin))).status_code == 200, path
    assert (await client.get("/api/v1/consultant/leads", headers=_bearer(admin))).status_code == 403

    rerouted = await client.post("/api/v1/admin/leads/lead-scope/reroute", headers=_bearer(admin))
    assert rerouted.status_code == 200
    assert rerouted.json()["consultant_id"] is None
    assert rerouted.json()["assignment_reason"] == "showroom"
    pending = (await client.get("/api/v1/staff/notifications", headers=_bearer(consultant))).json()
    assert [(item["lead_id"], item["can_claim"]) for item in pending["items"]] == [("lead-scope", True)]

    moved = await client.patch(f"/api/v1/admin/consultants/{consultant.id}", headers=_bearer(admin),
                               json={"showroom_id": "sr-hn-a"})
    assert moved.status_code == 200 and moved.json()["city"] == "hn"

    overview = (await client.get("/api/v1/admin/analytics/overview", headers=_bearer(admin))).json()
    assert {item["id"] for item in overview["showrooms"]} == {"sr-hcm-a", "sr-hcm-b", "sr-hn-a"}
    assert len(overview["trend"]) == 30
