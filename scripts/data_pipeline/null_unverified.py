"""Remove unsupported assertions from the serving data while retaining review hints."""

import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "data"


def update(path, fn):
    document = json.loads(path.read_text(encoding="utf-8"))
    fn(document)
    path.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    def facts(document):
        for row in document["facts"]:
            if row["verification_status"] != "VERIFIED" and row["value"] is not None:
                row["legacy_reference_value"] = row["value"]
                row["value"] = None
    update(DATA / "normalized/facts.json", facts)

    def specs(document):
        for row in document["specifications"]:
            if row["variant_id"] in {"vf6_eco", "vf6_plus", "vf8_all_new_base"}:
                row["dimensions"]["curb_weight_kg"] = None
            if row["variant_id"] == "vf8_all_new_base":
                row["charging"]["fast_charge_10_70_min"] = None
    update(DATA / "processed/specifications.json", specs)

    def normalized_features(document):
        for feature in document["features"]:
            for state in feature["availability"].values():
                if state["verification_status"] != "VERIFIED" and state.get("available") is not None:
                    state["legacy_reference_available"] = state["available"]
                    state["available"] = None
    update(DATA / "normalized/features.json", normalized_features)

    def processed_features(document):
        for feature in document["features"]:
            if feature.get("fact_type") == "UNVERIFIED_REFERENCE":
                feature["legacy_reference_availability"] = feature["availability"]
                feature["availability"] = {}
    update(DATA / "processed/features.json", processed_features)

    def colors(document):
        for row in document["colors"]:
            if row["verification_status"] != "VERIFIED" and row["available_variants"]:
                row["legacy_reference_variants"] = row["available_variants"]
                row["available_variants"] = []
    update(DATA / "normalized/colors.json", colors)
    update(DATA / "processed/colors.json", colors)


if __name__ == "__main__":
    main()
