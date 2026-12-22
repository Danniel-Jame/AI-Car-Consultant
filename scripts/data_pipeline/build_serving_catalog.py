"""Build a serving catalog from the normalized VinFast files.

Run with ``python -m scripts.data_pipeline.build_serving_catalog``.  Source
references are retained, but unreviewed values are never labelled verified.
"""

import json
from pathlib import Path

from scripts.data_pipeline.field_registry import canonical_field, evidence_state

ROOT = Path(__file__).resolve().parents[2]
NORMALIZED = ROOT / "data" / "normalized"
OUTPUT = ROOT / "data" / "catalog" / "catalog_normalized.json"


def read(name):
    return json.loads((NORMALIZED / name).read_text(encoding="utf-8"))


def build():
    vehicles = read("vehicles.json")["vehicles"]
    variants = read("variants.json")["variants"]
    prices = {x["variant_id"]: x for x in read("prices.json")["prices"]}
    facts = read("facts.json")["facts"]
    features = read("features.json")["features"]
    sources = read("sources.json")["sources"]
    asset_path = NORMALIZED / "assets.json"
    assets = json.loads(asset_path.read_text(encoding="utf-8"))["assets"] if asset_path.exists() else []
    group_path = NORMALIZED / "spec_groups.json"
    groups = json.loads(group_path.read_text(encoding="utf-8"))["groups"] if group_path.exists() else {}
    colors = read("colors.json")["colors"]

    document = {"sources": [{"id": s["source_id"], "name": s["title"], "url": s["url"], "priority": 10} for s in sources], "vehicles": []}
    for vehicle in vehicles:
        vid = vehicle["vehicle_id"]
        item = {"id": vid, "slug": vid.replace("_", "-"), "name": vehicle["model"],
                "brand": vehicle["manufacturer"], "market": vehicle["market"], "body_type": vehicle.get("body_type"),
                "description": vehicle.get("generation"), "active": vehicle["status"] == "CURRENT",
                "lifecycle_status": vehicle["status"], "variants": []}
        for variant in (v for v in variants if v["vehicle_id"] == vid):
            if variant.get("status") == "SUPERSEDED" and variant.get("alias_of"):
                continue  # Keep historical IDs in normalized data, not as duplicate choices.
            variant_id = variant["variant_id"]
            price = prices.get(variant_id)
            if not price or not price.get("list_vnd"):
                continue  # The existing serving schema requires a positive price.
            published_facts = []
            variant_facts = [f for f in facts if f["variant_id"] == variant_id]
            canonical = {}
            for fact in variant_facts:
                field = canonical_field(fact["field"])
                if "." not in field:
                    canonical.setdefault(field, []).append(fact)
            verified = {field: rows[0] for field, rows in canonical.items() if evidence_state(rows) == "VERIFIED"}
            for field, fact in verified.items():
                value = fact["value"]
                published_facts.append({"id": "fact-" + fact["fact_id"], "attribute": field,
                    "value_numeric": value if isinstance(value, (int, float)) and not isinstance(value, bool) else None,
                    "value_text": str(value) if not isinstance(value, (int, float)) or isinstance(value, bool) else None,
                    "unit": fact.get("unit"),
                    "measurement_standard": fact.get("measurement_standard"),
                    "source_id": fact["source_id"],
                    "source_locator": fact.get("source_locator"),
                    "captured_at": fact.get("captured_at", fact.get("retrieved_at")),
                    "variant_applicability": fact.get("variant_applicability", [variant_id]),
                    "effective_from": fact.get("effective_from") or fact["retrieved_at"],
                    "last_verified_at": fact["retrieved_at"],
                    "verification_status": ("verified" if fact.get("verification_status") == "VERIFIED"
                                            and any((fact.get("source_locator") or {}).values()) else "unverified")})
                if fact["field"] == "max_power_kw":
                    published_facts.append({"id": f"fact-{variant_id}-max-power-hp-derived",
                        "attribute": "max_power_hp_derived", "value_numeric": round(float(value) * 1.34102209),
                        "unit": "hp (xấp xỉ)", "source_id": fact["source_id"],
                        "effective_from": fact.get("effective_from") or fact["retrieved_at"],
                        "last_verified_at": fact["retrieved_at"], "verification_status": "unverified"})
            # Publish verified MSRP only when the price row has an exact
            # archived locator. Promotions are a separate, time-limited claim.
            for attribute, value in (("list_price_vnd", price["list_vnd"]), ("current_price_vnd", price.get("current_vnd"))):
                if value is not None:
                    price_effective = price.get("effective_from") or price.get("retrieved_at")
                    published_facts.append({"id": f"fact-{variant_id}-{attribute}", "attribute": attribute,
                        "value_numeric": value, "unit": "VND", "source_id": price["source_id"],
                        "effective_from": price_effective, "last_verified_at": price_effective,
                        "verification_status": ("verified" if attribute == "list_price_vnd"
                                                and price.get("verification_status") == "VERIFIED"
                                                and price.get("source_locator") else "unverified")})
            available = []
            for feature in features:
                state = feature.get("availability", {}).get(variant_id, {})
                if state.get("available") is True and state.get("verification_status") == "VERIFIED":
                    available.append({"code": feature["feature_id"], "name": feature["display_name"], "category": feature["category"]})
            item["variants"].append({"id": variant_id, "slug": variant_id.replace("_", "-"),
                "name": ((vehicle["model"] + " " + variant["name"]) if variant.get("name") and not variant["name"].startswith((vehicle["model"], "VF ")) else variant.get("name")) or variant_id.replace("_", " ").upper(),
                "price_vnd": price["list_vnd"], "seat_count": variant.get("seat_count") or vehicle["seat_count"],
                "range_km": verified.get("range_km", {}).get("value"),
                "battery_kwh": verified.get("battery_capacity_kwh", {}).get("value"),
                "active": variant["status"] == "CURRENT" and item["active"],
                "features": available, "facts": published_facts, "spec_groups": groups.get(variant_id, []),
                "assets": [{**{k: value for k, value in asset.items() if k != "vehicle_id"}, "id": f"{variant_id}-{asset['id']}"}
                           for asset in assets if asset["vehicle_id"] == vid and
                           (not asset.get("color_code") or any(c["color_id"] == asset["color_code"] and variant_id in c.get("available_variants", []) for c in colors))]})
        document["vehicles"].append(item)
    return document


if __name__ == "__main__":
    result = build()
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(result['vehicles'])} vehicles and {sum(len(v['variants']) for v in result['vehicles'])} variants to {OUTPUT}")
