"""Conservatively mark unarchived claims as unverified and emit an audit."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "data"
REVIEWED_CAPTURES = {"src_vf6_faq": ROOT / "raw/vinfast/vf6/faq_2026-09-26.json"}


def update(path, key):
    data = json.loads(path.read_text(encoding="utf-8"))
    changed = 0
    for item in data[key]:
        locator = item.get("source_locator") or {}
        source_id = item.get("source_id")
        raw = list((ROOT / "raw").rglob(f"{source_id}.*")) if source_id else []
        if source_id in REVIEWED_CAPTURES and REVIEWED_CAPTURES[source_id].exists():
            raw.append(REVIEWED_CAPTURES[source_id])
        if not raw or (key == "facts" and not any(locator.values())):
            if item.get("verification_status") != "UNVERIFIED":
                item["verification_status"] = "UNVERIFIED"
                changed += 1
            if key == "facts":
                item["origin"] = "LEGACY"
                item["verification_note"] = "Official URL referenced; primary source artifact and exact locator not archived."
            if key == "prices":
                item["verification_note"] = "Reference price; current offer and conditions require primary-source review."
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return changed


def update_features(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    changed = 0
    for feature in data["features"]:
        for state in feature.get("availability", {}).values():
            if state.get("verification_status") == "VERIFIED":
                state["verification_status"] = "UNVERIFIED"
                state["verification_note"] = "Primary source excerpt for this variant is not archived."
                changed += 1
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return changed


def update_processed(path, kind):
    data = json.loads(path.read_text(encoding="utf-8"))
    changed = 0
    if kind == "features":
        for feature in data["features"]:
            if feature.get("fact_type") == "OFFICIAL_FACT":
                feature["fact_type"] = "UNVERIFIED_REFERENCE"
                feature["verification_note"] = "Availability needs per-variant primary-source review."
                changed += 1
    else:
        for spec in data["specifications"]:
            for field in ("range", "price"):
                item = spec.get(field) or {}
                reviewed_range = field == "range" and spec["variant_id"].startswith("vf6_") and item.get("source_id") == "src_vf6_faq"
                if item.get("verification_status") == "VERIFIED" and not reviewed_range:
                    item["verification_status"] = "UNVERIFIED"
                    changed += 1
        data["notes"] = ["These values are reference data until primary-source excerpts and exact locators are archived."]
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return changed


if __name__ == "__main__":
    counts = {}
    for folder, filename, key in (("normalized", "facts.json", "facts"),
                                  ("normalized", "prices.json", "prices"),
                                  ("processed", "prices.json", "prices")):
        counts[f"{folder}/{filename}"] = update(ROOT / folder / filename, key)
    counts["normalized/features.json"] = update_features(ROOT / "normalized/features.json")
    counts["processed/features.json"] = update_processed(ROOT / "processed/features.json", "features")
    counts["processed/specifications.json"] = update_processed(ROOT / "processed/specifications.json", "specifications")
    out = ROOT / "quality" / "provenance_audit.json"
    totals = {}
    for folder, filename, key in (("normalized", "facts.json", "facts"),
                                  ("normalized", "prices.json", "prices"),
                                  ("processed", "prices.json", "prices")):
        rows = json.loads((ROOT / folder / filename).read_text(encoding="utf-8"))[key]
        totals[f"{folder}/{filename}"] = sum(row.get("verification_status") == "UNVERIFIED" for row in rows)
    feature_rows = json.loads((ROOT / "normalized/features.json").read_text(encoding="utf-8"))["features"]
    totals["normalized/features.json"] = sum(
        state.get("verification_status") == "UNVERIFIED"
        for feature in feature_rows for state in feature.get("availability", {}).values()
    )
    out.write_text(json.dumps({"policy": "No archived primary source and locator means UNVERIFIED", "changed_in_run": counts, "unverified_totals": totals}, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(counts))
