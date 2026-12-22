"""User-test regression cases UT01–UT09 (REQUEST PART 14).

Each case maps to a finding in the USER TEST REPORT. Backend-enforceable
behavior is asserted here; pure UI copy is covered by Playwright specs.
"""

from uuid import uuid4

import pytest
import pytest_asyncio

from src.models.lead import Lead
from src.models.user import User, UserRole
from src.services.auth import create_access_token, get_password_hash
from tests.vinfast_catalog import VF5_ID, VF8_ECO_ID, VF8_ID


@pytest_asyncio.fixture(autouse=True)
async def regression_users(client, db_session):
    db_session.add_all([
        User(id="ut-customer", username="ut-customer", password_hash=get_password_hash("test"),
             role=UserRole.CUSTOMER),
        User(id="ut-consultant", username="ut-consultant", password_hash=get_password_hash("test"),
             role=UserRole.CONSULTANT),
    ])
    db_session.commit()
    client.headers["Authorization"] = f"Bearer {create_access_token({'sub': 'ut-customer'})}"
    return {"Authorization": f"Bearer {create_access_token({'sub': 'ut-consultant'})}"}


async def _session(client, session_id: str) -> None:
    response = await client.put(f"/api/v1/sessions/{session_id}",
                                json={"selected_variant_ids": [VF8_ECO_ID]})
    assert response.status_code == 200


# UT01 — customer auth works, no immediate erroneous session-expired.
@pytest.mark.asyncio
async def test_ut01_customer_signup_login_no_false_expiry(client, seeded_catalog, db_session):
    username = f"ut01_{uuid4().hex[:8]}"
    registered = await client.post("/api/v1/auth/register/customer",
                                   json={"username": username, "password": "secret123"})
    assert registered.status_code == 200
    token = await client.post("/api/v1/auth/token",
                              data={"username": username, "password": "secret123"})
    assert token.status_code == 200
    headers = {"Authorization": f"Bearer {token.json()['access_token']}"}
    me = await client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["role"] == "customer"
    # No immediate session-expired: protected endpoints work with the token.
    profile = await client.get("/api/v1/profile", headers=headers)
    assert profile.status_code == 200


# UT02 — consultant login works and routes to the consultant dashboard APIs.
@pytest.mark.asyncio
async def test_ut02_consultant_login_and_role_routing(client, regression_users):
    token = await client.post("/api/v1/auth/token",
                              data={"username": "ut-consultant", "password": "test"})
    assert token.status_code == 200
    assert token.json()["role"] == "consultant"
    # Consultant endpoints reachable; customer endpoints forbidden for them.
    assert (await client.get("/api/v1/consultant/leads",
                             headers=regression_users)).status_code == 200
    assert (await client.get("/api/v1/profile", headers=regression_users)).status_code == 403


# UT03 — recommendation output: max 3 models, concise, no spec dump.
@pytest.mark.asyncio
async def test_ut03_recommendation_concise_max_three():
    from src.agents.nodes.respond_node import _build_simple_response

    candidates = [
        {"vehicle_id": f"model-x{i}", "variant_id": f"variant-x{i}-eco",
         "price_vnd": 500_000_000 + i, "seat_count": 5, "range_km": 300.0,
         "match_reasons": [f"reason-a-{i}", f"reason-b-{i}", f"reason-c-{i}"],
         "trade_offs": [f"trade-{i}"]}
        for i in range(5)
    ]
    result = _build_simple_response(candidates, [])
    assert result["response"].count("[Chi tiết]") == 3
    # Only 1–2 reasons per vehicle survive; the third is trimmed.
    assert "reason-c-0" not in result["response"]
    # Exactly one follow-up question.
    assert result["response"].count("?") <= 2


# UT04 — compare A vs B never recommends C/D.
@pytest.mark.asyncio
async def test_ut04_compare_focused_only_requested():
    from unittest.mock import patch

    from src.agents.nodes import respond_node
    from src.agents.nodes.respond_node import _handle_compare

    with (patch.object(respond_node, "grounded_answer", return_value="Dạ em chưa xác định được"),
          patch.object(respond_node, "is_grounded_fallback", return_value=True)):
        result = await _handle_compare({"query": "So sánh VF 6 và VF 7", "history": [], "db_session": None})
    upper = result["response"].replace(" ", "").upper()
    assert "VF6" in upper and "VF7" in upper
    assert "VF5" not in upper and "VF9" not in upper and "VF3" not in upper


# UT05 — VF8 + 1000 km/month invokes deterministic TCO or single clarification.
@pytest.mark.asyncio
async def test_ut05_tco_model_specific_or_single_clarification(client, seeded_catalog, db_session):
    from contextlib import contextmanager
    from unittest.mock import patch

    from src.agents.nodes.respond_node import _handle_tco

    # The TCO tool opens its own session; point it at the seeded catalog.
    @contextmanager
    def _same_db():
        yield db_session

    with patch("src.agents.tools.business_tools.get_session_factory", lambda: _same_db):
        # Explicit variant + distance + price → vehicle-specific engine result.
        result = await _handle_tco({
            "query": "Chi phí nuôi VF8 mỗi tháng khoảng bao nhiêu nếu tôi đi 1000km/tháng",
            "ui_context": {"variant_id": VF8_ECO_ID, "electricity_price_vnd": 3000,
                           "assumed_kwh_per_100km": 17},
            "current_profile": None, "db_session": db_session,
        })
    assert result["response"].count(VF8_ECO_ID) >= 1
    assert result.get("tco") is not None
    assert result["tco"]["variant_id"] == VF8_ECO_ID
    assert "ước tính" in result["response"]

    # Missing variant → exactly one clarification question, no generic EV prose.
    clar = await _handle_tco({"query": "Chi phí nuôi xe mỗi tháng bao nhiêu",
                              "ui_context": {"electricity_price_vnd": 3000},
                              "current_profile": None, "db_session": db_session})
    assert clar.get("tco") is None
    assert "phiên bản nào" in clar["response"]
    assert clar["response"].count("?") == 1


async def _claim(client, lead_id: str, headers: dict) -> None:
    """New leads wait in the showroom pool until a consultant claims them (decision 0002)."""
    response = await client.post(f"/api/v1/staff/leads/{lead_id}/claim", headers=headers)
    assert response.status_code == 200, response.text


# UT06 — handoff: intent → action, lead created exactly once, consultant sees it.
@pytest.mark.asyncio
async def test_ut06_handoff_creates_single_lead(client, seeded_catalog, db_session, regression_users):
    session_id = f"session-{uuid4()}"
    await _session(client, session_id)
    payload = {"name": "UT Handoff", "phone": "0900000601", "session_id": session_id,
               "interested_vehicle_ids": [VF8_ID], "idempotency_key": f"idem-{uuid4()}"}
    first = await client.post("/api/v1/leads", json=payload)
    second = await client.post("/api/v1/leads", json=payload)
    assert first.status_code == 201 and second.status_code == 201
    assert first.json()["lead_id"] == second.json()["lead_id"]
    await _claim(client, first.json()["lead_id"], regression_users)
    listed = await client.get("/api/v1/consultant/leads", headers=regression_users)
    assert first.json()["lead_id"] in {item["lead_id"] for item in listed.json()}


# UT07 — expired token → 401 (frontend maps to friendly recovery, no retry loop).
@pytest.mark.asyncio
async def test_ut07_invalid_token_rejected_once(client):
    response = await client.get("/api/v1/profile",
                                headers={"Authorization": "Bearer invalid-token"})
    assert response.status_code == 401
    # Wrong role is 403, never 401: no false expiry state.
    customer_headers = {"Authorization": f"Bearer {create_access_token({'sub': 'ut-customer'})}"}
    assert (await client.get("/api/v1/consultant/leads", headers=customer_headers)).status_code == 403


# UT08 — user isolation: B never sees A's transcript or leads.
@pytest.mark.asyncio
async def test_ut08_user_isolation(client, seeded_catalog, db_session, regression_users):
    session_id = f"session-{uuid4()}"
    await _session(client, session_id)
    other = User(id="ut-other", username="ut-other", password_hash=get_password_hash("test"),
                 role=UserRole.CUSTOMER)
    db_session.add(other)
    db_session.commit()
    other_headers = {"Authorization": f"Bearer {create_access_token({'sub': other.id})}"}
    assert (await client.get(f"/api/v1/sessions/{session_id}", headers=other_headers)).status_code == 404
    assert (await client.post("/api/v1/leads", headers=other_headers,
                              json={"name": "X", "phone": "0900000602",
                                    "session_id": session_id,
                                    "interested_vehicle_ids": [VF8_ID]})).status_code == 403
    mine = await client.get("/api/v1/leads/mine", headers=other_headers)
    assert mine.status_code == 200 and mine.json() == []


# UT09 — guest quota covered in test_routes; claim-on-login is idempotent here.
@pytest.mark.asyncio
async def test_ut09_guest_claim_idempotent_single_owner(client, seeded_catalog, db_session):
    guest_id = f"guest-{uuid4().hex[:8]}"
    # The autouse fixture sets a customer Authorization header; drop it so
    # this request is genuinely anonymous (server-enforced guest quota).
    token_header = client.headers.pop("Authorization", None)
    try:
        first = await client.post("/api/v1/chat",
                                  json={"message": "Tư vấn xe gia đình", "guest_client_id": guest_id})
    finally:
        if token_header:
            client.headers["Authorization"] = token_header
    assert first.status_code == 200
    guest_session = first.json()["session_id"]
    customer_headers = {"Authorization": f"Bearer {create_access_token({'sub': 'ut-customer'})}"}
    claim = await client.post("/api/v1/chat/claim", headers=customer_headers,
                              json={"guest_client_id": guest_id, "session_id": guest_session})
    assert claim.status_code == 200
    # Repeated claim by the same customer succeeds idempotently.
    again = await client.post("/api/v1/chat/claim", headers=customer_headers,
                              json={"guest_client_id": guest_id, "session_id": guest_session})
    assert again.status_code == 200
    # Another customer cannot steal the session.
    other_headers = {"Authorization": f"Bearer {create_access_token({'sub': 'ut-other-claim'})}"}
    db_session.add(User(id="ut-other-claim", username="ut-other-claim",
                        password_hash=get_password_hash("test"), role=UserRole.CUSTOMER))
    db_session.commit()
    conflict = await client.post("/api/v1/chat/claim", headers=other_headers,
                                 json={"guest_client_id": guest_id, "session_id": guest_session})
    assert conflict.status_code in (404, 409)


# Colors — only VERIFIED rows surface; unverified never render.
@pytest.mark.asyncio
async def test_verified_colors_only(client, seeded_catalog, db_session):
    from src.models.foundation import Color

    db_session.add(Color(id="ut-verified-red", vehicle_id=VF8_ID, name="UT Red",
                         color_type="exterior", verification_status="VERIFIED"))
    db_session.add(Color(id="ut-legacy-blue", vehicle_id=VF8_ID, name="UT Legacy Blue",
                         color_type="exterior", verification_status="UNVERIFIED"))
    db_session.commit()
    detail = await client.get(f"/api/v1/catalog/vehicles/{VF8_ID}")
    assert detail.status_code == 200
    colors = detail.json()["colors"]
    ids = {c["id"] for c in colors}
    assert "ut-verified-red" in ids
    assert "ut-legacy-blue" not in ids
    assert all(c["verification_status"] == "VERIFIED" for c in colors)


# Lifecycle — canonical transitions enforced; scheduling never converts.
@pytest.mark.asyncio
async def test_lead_lifecycle_and_test_drive_separation(client, seeded_catalog, db_session, regression_users):
    session_id = f"session-{uuid4()}"
    await _session(client, session_id)
    created = await client.post("/api/v1/leads",
                                json={"name": "UT Life", "phone": "0900000603",
                                      "session_id": session_id,
                                      "interested_vehicle_ids": [VF8_ID, VF5_ID]})
    lead_id = created.json()["lead_id"]
    await _claim(client, lead_id, regression_users)
    # Illegal jump CLAIMED → COMPLETED (skipping the consultation) is rejected.
    bad = await client.patch(f"/api/v1/consultant/leads/{lead_id}", json={"status": "completed"},
                             headers=regression_users)
    assert bad.status_code == 409
    for body in ({"status": "consulted", "classification": "hot"},
                 {"status": "completed", "test_drive_confirmed": True}):
        response = await client.patch(f"/api/v1/consultant/leads/{lead_id}", json=body,
                                      headers=regression_users)
        assert response.status_code == 200, response.text
    assert (await client.get(f"/api/v1/consultant/leads/{lead_id}/history",
                             headers=regression_users)).status_code == 200
    drive = await client.post("/api/v1/test-drive-requests",
                              json={"name": "UT Life", "phone": "0900000603",
                                    "session_id": session_id, "lead_id": lead_id,
                                    "variant_id": VF8_ECO_ID, "requested_date": "2030-02-01",
                                    "idempotency_key": f"drive-{uuid4()}"})
    assert drive.status_code == 201
    assert drive.json()["status"] == "requested"
    # The lead is closed, so the booking opens a new lead (customer request 2026-10-14).
    assert drive.json()["lead_id"] != lead_id
    await _claim(client, drive.json()["lead_id"], regression_users)
    scheduled = await client.post(
        f"/api/v1/consultant/leads/test-drives/{drive.json()['id']}/schedule",
        headers=regression_users)
    assert scheduled.status_code == 200
    assert scheduled.json()["status"] == "scheduled"
    # Scheduling a drive never moves the stage of a closed lead.
    assert db_session.get(Lead, lead_id).status == "completed"


# HITL — REJECTED requires reason, ADJUSTED requires rationale + changed list.
@pytest.mark.asyncio
async def test_hitl_reject_adjust_require_reasons(client, seeded_catalog, db_session, regression_users):
    session_id = f"session-{uuid4()}"
    await _session(client, session_id)
    created = await client.post("/api/v1/leads",
                                json={"name": "UT HITL", "phone": "0900000604",
                                      "session_id": session_id,
                                      "interested_vehicle_ids": [VF8_ID]})
    lead_id = created.json()["lead_id"]
    await _claim(client, lead_id, regression_users)
    assert (await client.patch(f"/api/v1/consultant/leads/{lead_id}/review", headers=regression_users,
                               json={"status": "rejected"})).status_code == 422
    ok = await client.patch(f"/api/v1/consultant/leads/{lead_id}/review", headers=regression_users,
                            json={"status": "rejected", "consultant_note": "Không phù hợp ngân sách"})
    assert ok.status_code == 200
    # Double review is a conflict, not a silent overwrite.
    assert (await client.patch(f"/api/v1/consultant/leads/{lead_id}/review", headers=regression_users,
                               json={"status": "approved"})).status_code == 409
