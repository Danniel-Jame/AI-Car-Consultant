import json
from pathlib import Path

import pytest

from scripts.data_pipeline.completeness import generate, summary
from scripts.data_pipeline.feature_taxonomy import canonical_feature, feature_value
from scripts.data_pipeline.field_registry import canonical_field, evidence_state
from scripts.data_pipeline.normalize_completion import normalize_features
from scripts.data_pipeline.normalize_completion_evidence import merge_fact
from scripts.data_pipeline.validate_completion import validate


def evidence(value, **kwargs):
    return {"value": value, "verification_status": "VERIFIED", "source_id": "official",
            "source_locator": {"page": 1}, **kwargs}


def test_canonical_usable_battery_and_stale_alias():
    report = generate()
    row = next(r for r in report["variants"] if r["variant_id"] == "vf2_base")
    battery = next(c for c in row["fields"] if c["field"] == "battery_usable_kwh")
    assert battery["state"] not in {"MISSING_SOURCE", "NOT_NORMALIZED"}
    assert canonical_field("battery_capacity_usable_kwh") == "battery_usable_kwh"
    assert "battery_capacity_usable_kwh" not in report["registry"]


def test_normalization_gap_is_distinct_from_missing_source(tmp_path):
    normalized = tmp_path / "normalized"
    normalized.mkdir()
    for name, rows in {"vehicles": [{"vehicle_id": "v", "status": "CURRENT"}],
                       "variants": [{"vehicle_id": "v", "variant_id": "v_plus", "status": "CURRENT"}],
                       "facts": [evidence("Có", vehicle_id="v", variant_id="v_plus", field="safety.abs")]}.items():
        (normalized / f"{name}.json").write_text(json.dumps({name: rows}), encoding="utf-8")
    cells = {c["field"]: c for c in generate(tmp_path)["variants"][0]["fields"]}
    assert cells["feature.abs"]["state"] == "NOT_NORMALIZED"
    assert cells["dc_max_kw"]["state"] == "MISSING_SOURCE"


def test_usable_battery_is_verified_when_capture_is_available(tmp_path):
    normalized = tmp_path / "normalized"
    normalized.mkdir()
    raw = tmp_path / "raw"
    raw.mkdir()
    (raw / "battery.json").write_text(json.dumps({"source_id": "official", "value": 18.3}), encoding="utf-8")
    for name, rows in {"vehicles": [{"vehicle_id": "v", "status": "CURRENT"}],
                       "variants": [{"vehicle_id": "v", "variant_id": "base", "status": "CURRENT"}],
                       "facts": [evidence(18.3, vehicle_id="v", variant_id="base", field="battery_usable_kwh", unit="kWh")]}.items():
        (normalized / f"{name}.json").write_text(json.dumps({name: rows}), encoding="utf-8")
    battery = next(c for c in generate(tmp_path)["variants"][0]["fields"] if c["field"] == "battery_usable_kwh")
    assert battery["state"] == "VERIFIED"


def test_conflicts_and_unknowns_do_not_become_verified():
    assert evidence_state([evidence(41.1), evidence(41.9)]) == "CONFLICT"
    assert evidence_state([evidence(None, verification_status="CONFLICT")]) == "CONFLICT"
    assert evidence_state([evidence(0)]) == "VERIFIED"
    assert evidence_state([evidence(False)]) == "VERIFIED"
    assert evidence_state([evidence(None)]) == "MISSING_SOURCE"
    assert evidence_state([evidence(11, verification_status="UNVERIFIED")]) == "UNVERIFIED"


def test_percentage_denominator_excludes_inapplicable_and_superseded():
    cells = [{"field": str(i), "state": state, "priority": 1} for i, state in enumerate(
        ["VERIFIED", "NOT_NORMALIZED", "MISSING_SOURCE", "CONFLICT", "NOT_APPLICABLE", "SUPERSEDED"])]
    result = summary(cells)
    assert result["applicable_count"] == 4
    assert result["verified_coverage_pct"] == 25
    assert result["counts"]["MISSING_SOURCE"] == 1


def test_feature_aliases_and_optional_applicability():
    assert {canonical_feature(x) for x in ["Camera 360", "360 Camera", "Around View Monitor", "Camera toàn cảnh"]} == {"camera_360"}
    assert feature_value("rear_camera", "Phụ kiện chính hãng") == (None, "optional")
    assert feature_value("rear_camera", None) == (None, None)
    assert feature_value("rear_camera", "Không") == (False, "standard")


def rows(name):
    return json.loads(Path(f"data/normalized/{name}.json").read_text(encoding="utf-8"))[name]


@pytest.mark.parametrize("variant,minimum", [("vf2_base", 10), ("vf_mpv7_base", 22)])
def test_reviewed_features_preserve_source_and_variant(variant, minimum):
    states = [f["availability"][variant] for f in rows("features") if variant in f["availability"]]
    assert len(states) >= minimum
    assert any(f["feature_id"] == "abs" and f["availability"][variant]["available"] is True for f in rows("features"))
    for state in states:
        if state.get("source_id", "").startswith("src_completion_"):
            assert state["variant_ids"] == [variant]
            assert state["source_locator"]["page"] > 0
            assert state["source_locator"]["original"].endswith(".pdf")
            assert state["source_display_text"]


def test_feature_normalization_does_not_spread_to_other_variants():
    doc = {"vehicle_id": "v", "variant_ids": ["plus"], "source_id": "official", "original": "v.pdf", "edition": "2026",
           "features": [{"key": "Camera 360", "name": "Camera", "category": "safety", "value": True, "text": "Camera", "page": 1}]}
    variants = [{"variant_id": key, "vehicle_id": "v"} for key in ["eco", "plus"]]
    result = normalize_features([], [doc], variants, "2026-10-02")
    assert result[0]["feature_id"] == "camera_360"
    assert set(result[0]["availability"]) == {"plus"}
    variants[1]["vehicle_id"] = "other"
    with pytest.raises(ValueError, match="Cross-model"):
        normalize_features([], [doc], variants, "2026-10-02")


def test_nerio_charging_agreement_and_usable_battery_distinction():
    # All archived sources agree: brochure 6.6 kW and comparison 6.6 kW.
    # No archived source supports 11 kW vehicle acceptance (that figure is a
    # wall-charger accessory rating, explicitly rejected as max AC).
    ac = next(f for f in rows("facts") if f["variant_id"] == "nerio_green_gk1dv" and f["field"] == "ac_max_kw")
    assert ac["value"] == 6.6 and ac["verification_status"] == "VERIFIED"
    # Gross 41.1 kWh and usable 41.9 kWh are distinct fields, not candidates.
    battery = next(f for f in rows("facts") if f["variant_id"] == "nerio_green_gk1dv" and f["field"] == "battery_capacity_kwh")
    assert battery["value"] == 41.1 and battery["verification_status"] == "VERIFIED"
    usable = next(f for f in rows("facts") if f["variant_id"] == "nerio_green_gk1dv" and f["field"] == "battery_usable_kwh")
    assert usable["value"] == 41.9 and usable["verification_status"] == "VERIFIED"
    merged = merge_fact(evidence(24), evidence(60))
    assert merged["verification_status"] == "CONFLICT" and merged["value"] is None


def test_exactly_one_primary_catalog_image_per_vehicle():
    assets = rows("assets")
    primaries = [a for a in assets if a["asset_type"] == "CATALOG_PRIMARY" and a.get("is_primary")]
    by_vehicle: dict[str, list] = {}
    for asset in primaries:
        by_vehicle.setdefault(asset["vehicle_id"], []).append(asset)
    for vehicle_id, candidates in by_vehicle.items():
        assert len(candidates) == 1, vehicle_id
        meta = candidates[0]["metadata_json"]
        assert (meta.get("width") or 0) >= 300, vehicle_id
    # Vehicles served with comparison renders must expose a primary image.
    assert {"ecvan", "herio_green", "limo_green", "minio_green", "nerio_green"} <= set(by_vehicle)


def test_nerio_image_and_historical_color_evidence():
    assets = [a for a in rows("assets") if a["vehicle_id"] == "nerio_green"]
    assert len(assets) >= 2
    assert {a["asset_type"] for a in assets} >= {"CATALOG_PRIMARY", "VEHICLE_DETAIL_HERO"}
    assert all(a["metadata_json"]["content_sha256"] for a in assets)
    colors = [c for c in rows("colors") if c["vehicle_id"] == "vfe34" and c["source_id"] == "src_completion_vfe34_colors"]
    assert len(colors) == 8 and all(c["hex"] is None and c["source_context"] for c in colors)
    nerio_colors = [c for c in rows("colors") if c["vehicle_id"] == "nerio_green"]
    assert all(c["hex"] is None and c["source_locator"] for c in nerio_colors if c["verification_status"] == "VERIFIED")


def test_charging_unit_guard_positive_and_negative():
    fact = evidence(24, fact_id="v_dc", variant_id="v", field="dc_max_kw", unit="kW")
    assert validate([fact], [], []) == []
    fact["unit"] = "kWh"
    assert validate([fact], [], []) == ["Wrong unit v_dc: expected kW"]


def test_conflict_scalar_and_feature_key_guards():
    fact = evidence(41.1, fact_id="v_battery", variant_id="v", field="battery_capacity_kwh", unit="kWh", verification_status="CONFLICT")
    assert any("Conflict scalar" in e for e in validate([fact], [], []))
    feature = {"feature_id": "camera_360", "availability": {}}
    assert validate([], [feature], []) == []
    assert any("Duplicate canonical feature" in e for e in validate([], [feature, {**feature, "feature_id": "Around View Monitor"}], []))


def test_image_hash_guard_detects_duplicate_content(tmp_path):
    directory = tmp_path / "frontend/public/vehicles"
    directory.mkdir(parents=True)
    (directory / "a.png").write_bytes(b"same-image-content")
    (directory / "b.png").write_bytes(b"same-image-content")
    first = {"id": "a", "vehicle_id": "v", "url": "/vehicles/a.png"}
    second = {"id": "b", "vehicle_id": "v", "url": "/vehicles/b.png"}
    assert validate([], [], [first], tmp_path) == []
    assert any("Duplicate image hash" in e for e in validate([], [], [first, second], tmp_path))


def test_no_inferred_lac_hong_fields_in_completion():
    assert not any(f["source_id"].startswith("src_completion_") and f["vehicle_id"].startswith("lac_hong") for f in rows("facts"))
    for variant in ("lac_hong_800s_base", "lac_hong_900s_base"):
        assert not any(variant in f["availability"] for f in rows("features"))
        assert not any(variant in c["available_variants"] for c in rows("colors"))


def test_serving_has_only_resolved_canonical_normalized_facts():
    from scripts.data_pipeline.build_serving_catalog import build
    document = build()
    unresolved = {(f["variant_id"], f["field"]) for f in rows("facts") if f["verification_status"] in {"CONFLICT", "CONFLICTED"}}
    for vehicle in document["vehicles"]:
        for variant in vehicle["variants"]:
            attributes = [f["attribute"] for f in variant["facts"]]
            assert len(attributes) == len(set(attributes))
            assert not any((variant["id"], attr) in unresolved for attr in attributes)
            assert all(canonical_field(attr) == attr for attr in attributes)
            assert all(f["verification_status"] == "verified" for f in variant["facts"] if not f["attribute"].endswith("_derived") and f["attribute"] != "current_price_vnd")
    assert validate(rows("facts"), rows("features"), rows("assets")) == []
