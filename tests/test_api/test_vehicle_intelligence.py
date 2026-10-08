"""Vehicle Intelligence namespace tests.

Covers: triple validation (vehicle/variant/part), deterministic payload
shape, unknown-stays-unknown semantics, AI-failure isolation, and the
compare-part verified diff. The LLM is patched (fast, offline); the
Sales Advisor graph is never invoked here.
"""

from unittest.mock import AsyncMock, patch

import pytest

from src.models.catalog import Feature, VariantFeature, Vehicle, VehicleVariant
from src.models.foundation import Part, PartFeature, PartVehicle
from src.services.vehicle_intelligence import clear_vehicle_intel_cache


def _seed_vi(db):
    db.add(Vehicle(id="vf7", slug="vf-7", name="VF 7", brand="VinFast",
                   market="VN", active=True, lifecycle_status="CURRENT"))
    db.add(Vehicle(id="vf8", slug="vf-8", name="VF 8", brand="VinFast",
                   market="VN", active=True, lifecycle_status="CURRENT"))
    db.add(VehicleVariant(id="vf7_plus", vehicle_id="vf7", slug="vf7-plus",
                           name="VF 7 Plus", price_vnd=900_000_000,
                           seat_count=5, active=True, spec_groups=[]))
    db.add(VehicleVariant(id="vf8_eco", vehicle_id="vf8", slug="vf8-eco",
                           name="VF 8 Eco", price_vnd=850_000_000,
                           seat_count=5, active=True, spec_groups=[]))
    db.add(Part(id="charging_port", name="Cổng sạc", category="exterior",
                customer_need_tags=[], benefit_tags=[], related_spec_fields=[]))
    db.add(Part(id="roof", name="Nóc xe", category="exterior",
                customer_need_tags=[], benefit_tags=[], related_spec_fields=[]))
    db.add(PartVehicle(part_id="charging_port", vehicle_id="vf7"))
    db.add(PartVehicle(part_id="charging_port", vehicle_id="vf8"))
    db.add(PartVehicle(part_id="roof", vehicle_id="vf7"))
    db.add(Feature(id="f-dc", code="dc_fast_charging", name="Sạc nhanh DC", category="sac"))
    db.add(Feature(id="f-roof", code="panoramic_glass_roof", name="Trần kính toàn cảnh", category="ngoai_that"))
    db.add(PartFeature(part_id="charging_port", feature_id="f-dc"))
    db.add(PartFeature(part_id="roof", feature_id="f-roof"))
    db.add(VariantFeature(variant_id="vf7_plus", feature_id="f-dc",
                          available=True, verification_status="verified"))
    db.add(VariantFeature(variant_id="vf8_eco", feature_id="f-dc",
                          available=False, verification_status="verified"))
    db.commit()


@pytest.fixture
def vi_seed(db_session):
    _seed_vi(db_session)
    clear_vehicle_intel_cache()
    return db_session


def _llm_ok(text="Giải thích AI."):
    msg = AsyncMock()
    msg.content = text
    llm = AsyncMock()
    llm.ainvoke.return_value = msg
    llm.model = "test-fast"
    return patch("src.services.vehicle_intelligence.get_vehicle_intel_llm", return_value=llm)


@pytest.mark.asyncio
async def test_explain_part_returns_deterministic_payload(client, vi_seed):
    with _llm_ok():
        r = await client.post("/api/v1/vehicle-intelligence/explain-part", json={
            "vehicle_id": "vf7", "variant_id": "vf7_plus", "part_id": "charging_port"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["part_id"] == "charging_port"
    assert data["title"] == "Cổng sạc"
    assert data["verified_features"] == [
        {"code": "dc_fast_charging", "name": "Sạc nhanh DC", "available": True, "value": None}]
    assert data["ai_explanation"] == "Giải thích AI."
    assert data["suggested_actions"] == ["compare", "ask_more"]


@pytest.mark.asyncio
async def test_explain_unknown_part_is_404(client, vi_seed):
    r = await client.post("/api/v1/vehicle-intelligence/explain-part", json={
        "vehicle_id": "vf7", "variant_id": "vf7_plus", "part_id": "warp_drive"})
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_explain_part_wrong_vehicle_is_404(client, vi_seed):
    # roof exists globally but is not linked to vf8 → must not leak across vehicles.
    r = await client.post("/api/v1/vehicle-intelligence/explain-part", json={
        "vehicle_id": "vf8", "variant_id": "vf8_eco", "part_id": "roof"})
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_explain_variant_mismatch_is_404(client, vi_seed):
    r = await client.post("/api/v1/vehicle-intelligence/explain-part", json={
        "vehicle_id": "vf7", "variant_id": "vf8_eco", "part_id": "charging_port"})
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_ai_failure_still_returns_deterministic(client, vi_seed):
    with patch("src.services.vehicle_intelligence.get_vehicle_intel_llm",
               side_effect=RuntimeError("model down")):
        r = await client.post("/api/v1/vehicle-intelligence/explain-part", json={
            "vehicle_id": "vf7", "variant_id": "vf7_plus", "part_id": "charging_port"})
    assert r.status_code == 200
    data = r.json()
    assert data["ai_explanation"] is None
    assert data["verified_features"][0]["available"] is True


@pytest.mark.asyncio
async def test_compare_part_verified_diff(client, vi_seed):
    with _llm_ok("So sánh AI."):
        r = await client.post("/api/v1/vehicle-intelligence/compare-part", json={
            "vehicle_id": "vf7", "variant_id": "vf7_plus", "part_id": "charging_port",
            "other_vehicle_id": "vf8", "other_variant_id": "vf8_eco"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["common_present"] == []
    assert data["only_left"] == ["Sạc nhanh DC"]
    assert data["only_right"] == []
    assert data["left"]["variant_id"] == "vf7_plus"
    assert data["right"]["variant_id"] == "vf8_eco"


@pytest.mark.asyncio
async def test_query_part_answers_without_chat_state(client, vi_seed):
    with _llm_ok("Trả lời AI."):
        r = await client.post("/api/v1/vehicle-intelligence/query", json={
            "vehicle_id": "vf7", "variant_id": "vf7_plus", "part_id": "charging_port",
            "question": "Cổng sạc dùng để làm gì?",
            "history": [{"question": "Pin bao lâu?", "answer": "Chưa rõ."}]})
    assert r.status_code == 200, r.text
    assert r.json()["answer"] == "Trả lời AI."
