"""Apply reviewed VF 6 FAQ facts to normalized and processed data."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "data/raw/vinfast/vf6/faq_2026-09-26.json"
FACTS = ROOT / "data/normalized/facts.json"
SPECS = ROOT / "data/processed/specifications.json"
SOURCE_ID = "src_vf6_faq"
STAMP = "2026-09-26T00:00:00Z"


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    capture = json.loads(SOURCE.read_text(encoding="utf-8"))
    facts_doc = json.loads(FACTS.read_text(encoding="utf-8"))
    specs_doc = json.loads(SPECS.read_text(encoding="utf-8"))
    existing = {(f["variant_id"], f["field"]): f for f in facts_doc["facts"]}
    specs = {s["variant_id"]: s for s in specs_doc["specifications"]}
    changes = 0
    for section in capture["sections"]:
        locator = section["locator"]
        for variant_id in ("vf6_eco", "vf6_plus"):
            entries = section.get("facts_by_variant", {}).get(variant_id, section.get("facts", {}))
            for field, value in entries.items():
                key = (variant_id, field)
                fact = existing.get(key)
                if fact is None:
                    fact = {"fact_id": f"{variant_id}_{field}", "vehicle_id": "vf6", "variant_id": variant_id, "field": field}
                    facts_doc["facts"].append(fact)
                    existing[key] = fact
                fact.update({"value": value, "unit": "min" if field.endswith("_min") else ("km" if field == "range_km" else "kW" if field.endswith("_kw") else "Nm" if field.endswith("_nm") else "mm"),
                    "measurement_standard": section.get("measurement_standard"), "origin": "CRAWLED_OFFICIAL",
                    "source_id": SOURCE_ID, "source_locator": {"page": None, "section": locator},
                    "retrieved_at": STAMP, "effective_from": None, "effective_to": None,
                    "verification_status": "VERIFIED"})
                fact.pop("verification_note", None)
                target = specs[variant_id]
                if field in {"length_mm", "width_mm", "height_mm", "wheelbase_mm"}:
                    target["dimensions"][field] = value
                elif field in {"max_power_kw", "max_torque_nm"}:
                    target["powertrain"][field] = value
                elif field == "range_km":
                    target["range"].update({"value_km": value, "measurement_standard": section["measurement_standard"], "source_id": SOURCE_ID, "verification_status": "VERIFIED"})
                elif field in {"ac_max_kw", "dc_max_kw", "fast_charge_10_70_min"}:
                    target["charging"][field] = value
                changes += 1
    write(FACTS, facts_doc)
    write(SPECS, specs_doc)
    print(f"Reconciled {changes} VF 6 fact values with FAQ sections")


if __name__ == "__main__":
    main()
