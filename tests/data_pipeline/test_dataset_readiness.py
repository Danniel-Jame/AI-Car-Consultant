from pathlib import Path

import pytest

from scripts.data_pipeline.audit_dataset import audit
from scripts.data_pipeline.reconcile_warranty import build as build_warranty

RAW_GENERAL_DIR = Path(__file__).resolve().parents[2] / "data" / "raw" / "vinfast" / "general"
requires_raw_captures = pytest.mark.skipif(
    not any(RAW_GENERAL_DIR.glob("*.json")),
    reason="data/raw/vinfast/general is local-only (not in the repository); run where the raw captures exist",
)


@requires_raw_captures
def test_warranty_groups_follow_archived_excerpt():
    policy = build_warranty()
    personal = {vehicle_id: row for row in policy["warranties"] for vehicle_id in row["vehicle_ids"]}
    assert personal["vf7"]["vehicle_warranty"] == {"years": 7, "km": 160000}
    assert personal["vf8_all_new"]["battery_warranty"] == {"years": 8, "km": 160000}
    assert personal["vf8"]["vehicle_warranty"] == {"years": 10, "km": 200000}
    assert policy["charging_policy"]["verification_status"] == "VERIFIED"
    assert policy["charging_policy"]["free_charges_per_month"] == 10


@requires_raw_captures
def test_dataset_audit_reports_real_coverage():
    report = audit()
    assert report["errors"] == []
    assert report["status"] == "PARTIAL"
    assert report["summary"]["verified_facts"] >= 150
    assert report["summary"]["verified_prices"] == 27
    assert report["summary"]["reviewed_text_extracts"] == 20
    assert report["summary"]["archived_original_documents"] >= 14
    assert next(row for row in report["vehicle_coverage"] if row["vehicle_id"] == "vf8_all_new")["verified_color_count"] == 12


def test_vf7_plus_price_and_range_use_same_configuration():
    import json
    from pathlib import Path

    root = Path(__file__).resolve().parents[2] / "data"
    prices = {row["variant_id"]: row for row in json.loads((root / "normalized/prices.json").read_text(encoding="utf-8"))["prices"]}
    specs = {row["variant_id"]: row for row in json.loads((root / "processed/specifications.json").read_text(encoding="utf-8"))["specifications"]}
    for variant_id, amount in (("vf7_plus", 830000000), ("vf7_plus_panoramic", 850000000)):
        assert prices[variant_id]["list_vnd"] == amount
        assert prices[variant_id]["verification_status"] == "VERIFIED"
    # The new comparison source explicitly includes optional AWD. A single
    # scalar must not hide that unresolved configuration: the regenerated
    # serving specs omit the key entirely instead of publishing a guess.
    assert prices["vf7_plus"]["source_id"] == "src_vinfast_compare_dataset_2026"
    assert specs["vf7_plus"]["powertrain"].get("drivetrain") is None
    # Battery is a single figure for both motor options in the 2026-10-12 capture (70 kWh); range still differs.
    assert specs["vf7_plus"]["battery"]["capacity_kwh"] == 70
    assert specs["vf7_plus"]["range"]["value_km"] is None
    assert "FWD" in prices["vf7_plus_panoramic"]["source_locator"]["configuration"]
    assert specs["vf7_plus_panoramic"]["range"]["value_km"] == 504
