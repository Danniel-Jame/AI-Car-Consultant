"""Add registry-listed companion models to the normalized vehicle catalog.

This keeps VF Wild and VinBus in the same serving catalog as the passenger and
cargo rows, without inventing variant, price, or specification data.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REGISTRY = ROOT / "data/sources/vinfast_vehicle_registry.json"
VEHICLES = ROOT / "data/normalized/vehicles.json"

COMPANIONS = {
    "vf_wild": {
        "source_ids": ["src_vf_wild_product_page_2026"],
        "vehicle_type": "passenger_car",
        "marketing_category": "personal",
    },
    "vinbus": {
        "source_ids": ["src_vinbus_electric_bus_2026", "src_vinbus_home_2026"],
        "vehicle_type": "public_transit_bus",
        "marketing_category": "commercial",
    },
}


def include_companion_models() -> int:
    registry = json.loads(REGISTRY.read_text(encoding="utf-8"))
    document = json.loads(VEHICLES.read_text(encoding="utf-8"))
    indexed = {row["vehicle_id"]: row for row in document["vehicles"]}
    for source_row in registry["vehicles"]:
        vehicle_id = source_row.get("vehicle_id", source_row.get("id"))
        if vehicle_id not in COMPANIONS:
            continue
        extra = COMPANIONS[vehicle_id]
        row = {
            "vehicle_id": vehicle_id,
            "legacy_ids": [],
            "manufacturer": "VinFast",
            "model": source_row["model"],
            "status": source_row["status"],
            "generation": None,
            "seat_count": None,
            "fuel_type": None,
            "market": "VN",
            "source_ids": extra["source_ids"],
            "body_type": source_row["body_type"],
            "powertrain_type": None,
            "is_pure_electric": None,
            "marketing_category": extra["marketing_category"],
            "vehicle_type": extra["vehicle_type"],
        }
        indexed[vehicle_id] = row
    document["scope"] = "VN_VINFAST_PASSENGER_CARGO_AND_COMPANION_MODELS"
    document["vehicles"] = list(indexed.values())
    VEHICLES.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return len(document["vehicles"])


if __name__ == "__main__":
    print(f"Normalized {include_companion_models()} vehicles")
