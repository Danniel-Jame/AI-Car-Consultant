import json
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[2] / "data"
NORMALIZED_DIR = DATA_DIR / "normalized"
LEGACY_DEMO_DIR = DATA_DIR / "legacy" / "demo_catalog"

def load_json(path):
    if not path.exists():
        return {}
    with open(path, encoding='utf-8') as f:
        return json.load(f)

def test_canonical_ids_and_demo_separation():
    demo_vehicles = load_json(LEGACY_DEMO_DIR / "vehicles.json")
    if demo_vehicles:
        demo_ids = [v["id"] for v in demo_vehicles.get("vehicles", [])]
        assert "vehicle-x5" in demo_ids, "Demo IDs should be isolated"
    norm_vehicles = load_json(NORMALIZED_DIR / "vehicles.json")
    for v in norm_vehicles.get("vehicles", []):
        assert v["vehicle_id"] and not v["vehicle_id"].startswith(("vehicle-x", "model-x")), f"Demo ID leaked: {v['vehicle_id']}"

def test_legacy_id_mapping():
    norm_vehicles = load_json(NORMALIZED_DIR / "vehicles.json")
    vf6 = next((v for v in norm_vehicles["vehicles"] if v["vehicle_id"] == "vf6"), None)
    assert vf6 is not None
    assert "model-x6" in vf6["legacy_ids"]

def test_vehicle_variant_integrity():
    vehicles = load_json(NORMALIZED_DIR / "vehicles.json")
    variants = load_json(NORMALIZED_DIR / "variants.json")
    v_ids = {v["vehicle_id"] for v in vehicles.get("vehicles", [])}
    for var in variants.get("variants", []):
        assert var["vehicle_id"] in v_ids, f"Orphan variant {var['variant_id']}"

def test_part_feature_integrity():
    features = load_json(NORMALIZED_DIR / "features.json")
    mappings = load_json(NORMALIZED_DIR / "part_feature_map.json")
    f_ids = {f["feature_id"] for f in features.get("features", [])}
    for m in mappings.get("mappings", []):
        for fid in m.get("feature_ids", []):
            assert fid in f_ids, f"Orphan feature reference {fid} in part {m['part_id']}"

def test_feature_availability_provenance():
    features = load_json(NORMALIZED_DIR / "features.json")
    for f in features.get("features", []):
        for var_id, avail in f.get("availability", {}).items():
            if avail.get("available") is True:
                assert avail.get("verification_status") in ["VERIFIED", "UNVERIFIED"]

def test_color_variant_integrity():
    colors = load_json(NORMALIZED_DIR / "colors.json")
    variants = load_json(NORMALIZED_DIR / "variants.json")
    var_ids = {v["variant_id"] for v in variants.get("variants", [])}
    for c in colors.get("colors", []):
        for vid in c.get("available_variants", []):
            assert vid in var_ids, f"Orphan color variant {vid}"

def test_price_history_and_effective_dates():
    prices = load_json(NORMALIZED_DIR / "prices.json")
    for p in prices.get("prices", []):
        assert "price_id" in p
        assert "effective_from" in p
        assert p.get("verification_status") in {"VERIFIED", "UNVERIFIED"}
        if p.get("verification_status") == "VERIFIED":
            assert p.get("source_locator")

def test_null_handling_and_no_ai_generated():
    facts = load_json(NORMALIZED_DIR / "facts.json")
    for fact in facts.get("facts", []):
        assert fact["value"] is not None if fact["verification_status"] == "VERIFIED" else fact["value"] is None
        assert fact["origin"] != "AI_GENERATED"
        assert fact["origin"] in ["CRAWLED_OFFICIAL", "DERIVED_DETERMINISTIC", "LEGACY", "MANUFACTURER_BROCHURE_DEALER_MIRROR", "OFFICIAL_PRESS_ANNOUNCEMENT", "OFFICIAL_PAGE_FIELD_CAPTURE", "THIRD_PARTY_PUBLICATION"]
        if fact["verification_status"] == "VERIFIED":
            assert any((fact.get("source_locator") or {}).values())

if __name__ == "__main__":
    tests = [
        test_canonical_ids_and_demo_separation,
        test_legacy_id_mapping,
        test_vehicle_variant_integrity,
        test_part_feature_integrity,
        test_feature_availability_provenance,
        test_color_variant_integrity,
        test_price_history_and_effective_dates,
        test_null_handling_and_no_ai_generated
    ]
    for test in tests:
        test()
    print("All tests passed!")
