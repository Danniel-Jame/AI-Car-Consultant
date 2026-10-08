"""VF Wild launch evidence must remain attached to the served model."""

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
NORMALIZED = ROOT / "data" / "normalized"


def rows(filename: str, key: str):
    return json.loads((NORMALIZED / filename).read_text(encoding="utf-8"))[key]


def test_vf_wild_launch_colors_and_distinct_media():
    vehicle = next(v for v in rows("vehicles.json", "vehicles") if v["vehicle_id"] == "vf_wild")
    variant = next(v for v in rows("variants.json", "variants") if v["variant_id"] == "vf_wild_base")
    colors = [c for c in rows("colors.json", "colors") if c["vehicle_id"] == "vf_wild"]
    assets = [a for a in rows("assets.json", "assets") if a["vehicle_id"] == "vf_wild"]

    assert vehicle["status"] == variant["status"] == "CURRENT"
    assert {c["display_name"] for c in colors} == {"Jet Black", "Infinity Blanc", "Solar Ruby", "Stealth Gray"}
    assert all(c.get("image_url") for c in colors)
    assert {a["color_code"] for a in assets if a["asset_type"] == "VEHICLE_COLOR"} == {c["color_id"] for c in colors}
    assert len({a["url"] for a in assets if a["asset_type"] == "VEHICLE_EXTERIOR"}) >= 5
    assert len({a["url"] for a in assets if a["asset_type"] == "VEHICLE_INTERIOR"}) >= 4
