"""Build a serving catalog from the normalized VinFast files.

Run with ``python -m scripts.data_pipeline.build_serving_catalog``.  Source
references are retained, but unreviewed values are never labelled verified.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NORMALIZED = ROOT / "data" / "normalized"
OUTPUT = ROOT / "data" / "catalog" / "catalog_normalized.json"


def read(name):
    return json.loads((NORMALIZED / name).read_text(encoding="utf-8"))


def build():
    vehicles = read("vehicles.json")["vehicles"]
    variants = read("variants.json")["variants"]
    specs = {x["variant_id"]: x for x in json.loads((ROOT / "data/processed/specifications.json").read_text(encoding="utf-8"))["specifications"]}
    prices = {x["variant_id"]: x for x in read("prices.json")["prices"]}
    facts = read("facts.json")["facts"]
    features = read("features.json")["features"]
    sources = read("sources.json")["sources"]

    document = {"sources": [{"id": s["source_id"], "name": s["title"], "url": s["url"], "priority": 10} for s in sources], "vehicles": []}
    for vehicle in vehicles:
        vid = vehicle["vehicle_id"]
        item = {"id": vid, "slug": vid.replace("_", "-"), "name": vehicle["model"],
                "brand": vehicle["manufacturer"], "market": vehicle["market"], "body_type": vehicle.get("body_type"),
                "description": vehicle.get("generation"), "active": vehicle["status"] == "CURRENT", "variants": []}
        for variant in (v for v in variants if v["vehicle_id"] == vid):
            variant_id = variant["variant_id"]
            spec = specs.get(variant_id, {})
            price = prices.get(variant_id)
            if not price or not price.get("list_vnd"):
                continue  # The existing serving schema requires a positive price.
            published_facts = []
            for fact in (f for f in facts if f["variant_id"] == variant_id and f.get("value") is not None):
                value = fact["value"]
                published_facts.append({"id": "fact-" + fact["fact_id"], "attribute": fact["field"],
                    "value_numeric": value if isinstance(value, (int, float)) and not isinstance(value, bool) else None,
                    "value_text": str(value) if not isinstance(value, (int, float)) or isinstance(value, bool) else None,
                    "unit": (f"{fact.get('unit')} ({fact['measurement_standard']})"
                             if fact.get("measurement_standard") else fact.get("unit")),
                    "source_id": fact["source_id"],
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
                    published_facts.append({"id": f"fact-{variant_id}-{attribute}", "attribute": attribute,
                        "value_numeric": value, "unit": "VND", "source_id": price["source_id"],
                        "effective_from": price["effective_from"], "last_verified_at": price["effective_from"],
                        "verification_status": ("verified" if attribute == "list_price_vnd"
                                                and price.get("verification_status") == "VERIFIED"
                                                and price.get("source_locator") else "unverified")})
            available = []
            for feature in features:
                state = feature.get("availability", {}).get(variant_id, {})
                if state.get("available") is True and state.get("verification_status") == "VERIFIED":
                    available.append({"code": feature["feature_id"], "name": feature["display_name"], "category": feature["category"]})
            item["variants"].append({"id": variant_id, "slug": variant_id.replace("_", "-"),
                "name": variant.get("name") or variant_id.replace("_", " ").upper(),
                "price_vnd": price["list_vnd"], "seat_count": vehicle["seat_count"],
                "range_km": spec.get("range", {}).get("value_km"),
                "battery_kwh": spec.get("battery", {}).get("capacity_kwh"),
                "active": variant["status"] == "CURRENT" and item["active"],
                "features": available, "facts": published_facts, "assets": []})
        document["vehicles"].append(item)
    return document


if __name__ == "__main__":
    result = build()
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(result['vehicles'])} vehicles and {sum(len(v['variants']) for v in result['vehicles'])} variants to {OUTPUT}")
