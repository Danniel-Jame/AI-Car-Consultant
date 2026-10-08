"""Behavior Intelligence tests: ingest validation, PII stripping,
rule-based session summary, and consultant overview counts.
"""

import pytest

from src.models.behavior import BehaviorEvent


def _post(client, **kw):
    payload = {"event": "vehicle_part_click", "session_id": "s-1",
               "vehicle_id": "vf7", "variant_id": "vf7_plus",
               "part_id": "charging_port", "experience_mode": "explore"}
    payload.update(kw)
    return client.post("/api/v1/behavior/events", json=payload)


@pytest.mark.asyncio
async def test_ingest_accepts_valid_event(client, db_session):
    r = await _post(client)
    assert r.status_code == 202, r.text
    assert r.json() == {"accepted": True}


@pytest.mark.asyncio
async def test_ingest_rejects_unknown_event_type(client, db_session):
    r = await _post(client, event="mouse_move_x431")
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_ingest_strips_pii_metadata(client, db_session):
    r = await _post(client, metadata={"phone": "0900000000", "note": "secret",
                                      "part_id": "charging_port"})
    assert r.status_code == 202
    stored = db_session.query(BehaviorEvent).one()
    assert stored.metadata_json == {"part_id": "charging_port"}


@pytest.mark.asyncio
async def test_session_summary_rules(client, db_session):
    await _post(client, event="vehicle_view")
    await _post(client, event="vehicle_part_click")
    await _post(client, event="tco_calculate", part_id=None)
    # consultant-only endpoint: anonymous must be rejected
    r = await client.get("/api/v1/consultant/behavior/sessions/s-1/summary")
    assert r.status_code in (401, 403)


def test_summarize_session_rule_based(db_session):
    from src.services.behavior import record_event, summarize_session
    record_event(db_session, session_id="s-9", vehicle_id="vf7",
                 variant_id="vf7_plus", event_type="vehicle_view",
                 experience_mode="image")
    record_event(db_session, session_id="s-9", vehicle_id="vf7",
                 variant_id="vf7_plus", event_type="vehicle_part_click",
                 part_id="adas", experience_mode="explore")
    record_event(db_session, session_id="s-9", vehicle_id="vf7",
                 event_type="tco_calculate", experience_mode="image")
    profile = summarize_session(db_session, "s-9")
    assert profile["primary_vehicle"] == "vf7"
    assert profile["journey_stage"] == "evaluation"
    assert "calculated_tco" in profile["intent_signals"]
    assert profile["suggested_next_action"]
    assert "84%" not in str(profile) and "probability" not in str(profile).lower()
