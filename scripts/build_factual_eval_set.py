"""Pin a catalog-derived factual regression set with source provenance."""

import json
from pathlib import Path

CATALOG = Path("data/catalog/catalog_normalized.json")
OUTPUT = Path("eval/Golden/catalog_factual_50.json")
LEGACY = Path("eval/Golden/golden_cases_200.json")
ATTRIBUTES = {
    "list_price_vnd": "Giá niêm yết",
    "range_km": "Quãng đường",
    "battery_capacity_kwh": "Pin",
    "length_mm": "Chiều dài",
    "width_mm": "Chiều rộng",
}
EXCLUDED = {"vf7_plus", "vf7_plus_panoramic", "vf8_all_new_base"}


def main() -> None:
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    sources = {source["id"]: source for source in catalog["sources"]}
    cases = []
    for vehicle in catalog["vehicles"]:
        for variant in vehicle["variants"]:
            if variant["id"] in EXCLUDED:
                continue
            facts = {fact["attribute"]: fact for fact in variant["facts"]}
            for attribute, term in ATTRIBUTES.items():
                fact = facts[attribute]
                assert fact["verification_status"].lower() == "verified"
                assert fact["value_numeric"] is not None
                source = sources[fact["source_id"]]
                assert source["url"]
                cases.append({
                    "id": f"CF-{len(cases) + 1:03d}",
                    "category": attribute,
                    "question": f"{term} {vehicle['name']} {variant['name'].split()[-1]} bao nhiêu?",
                    "variant_id": variant["id"],
                    "attribute": attribute,
                    "expected_value": fact["value_numeric"],
                    "unit": fact["unit"],
                    "source_id": fact["source_id"],
                    "source_url": source["url"],
                    "verification_status": "verified",
                })
    assert len(cases) == 50
    supported_legacy = [case for case in json.loads(LEGACY.read_text(encoding="utf-8"))["cases"]
                        if case["id"] in {"gc012", "gc022"}]
    assert len(supported_legacy) == 2
    OUTPUT.write_text(json.dumps({"version": 1, "catalog": str(CATALOG), "cases": cases,
                                  "reused_legacy_cases": supported_legacy},
                                 ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(cases)} verified catalog cases and {len(supported_legacy)} legacy cases to {OUTPUT}")


if __name__ == "__main__":
    main()
