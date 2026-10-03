"""Reproducible completeness of the normalized catalog, including unpriced models.

MISSING_SOURCE means no usable evidence in the inspected inventory, not a claim
that no public source exists. Percentages use a fixed registry, never the number
of rows somebody happened to normalize. Model scores aggregate variant cells.
"""
import argparse
import hashlib
import json
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

from scripts.data_pipeline.field_registry import FIELD_UNITS, STATES, canonical_field, evidence_state, priority

ROOT = Path(__file__).resolve().parents[2]


def read(data, name, key, default=None):
    path = data / name
    return json.loads(path.read_text(encoding="utf-8")).get(key, default) if path.exists() else default


def summary(cells):
    counts = {s: 0 for s in STATES}
    counts.update(Counter(c["state"] for c in cells))
    denominator = len(cells) - counts["NOT_APPLICABLE"] - counts["SUPERSEDED"]
    return {"counts": counts, "applicable_count": denominator,
            "verified_coverage_pct": round(100 * counts["VERIFIED"] / denominator, 2) if denominator else None,
            "remaining_priority_fields": [{"field": c["field"], "state": c["state"], "priority": c["priority"]}
                                          for c in cells if c["state"] not in {"VERIFIED", "NOT_APPLICABLE", "SUPERSEDED"}]}


def inspect_evidence(rows, data, source_map, archived_source_ids):
    result = []
    for row in rows:
        source = source_map.get(row.get("source_id"), {})
        locator = row.get("source_locator") or {}
        paths = [locator.get("original"), locator.get("capture"), source.get("original_capture"), source.get("raw_capture")]
        available = any((data / p).is_file() for p in paths if isinstance(p, str)) or row.get("source_id") in archived_source_ids
        item = {**row, "source_capture_available": available}
        if row.get("verification_status") == "VERIFIED" and not available:
            item.update(verification_status="UNVERIFIED", declared_verification_status="VERIFIED", verification_note="Referenced capture unavailable in inspected inventory; retained claim is not reverified")
        result.append(item)
    return result


def image_coverage(assets, vehicle_id, root=ROOT):
    rows = [a for a in assets if a["vehicle_id"] == vehicle_id]
    hashes, categories, duplicates = set(), Counter(), []
    types = {"VEHICLE_INTERIOR": "interior", "VEHICLE_COLOR": "color_specific",
             "VEHICLE_DETAIL_HERO": "banner", "CATALOG_PRIMARY": "exterior",
             "LIFESTYLE": "lifestyle", "TECHNICAL": "technical", "VEHICLE_EXTERIOR": "exterior"}
    for row in rows:
        path = root / "frontend/public" / row["url"].lstrip("/")
        digest = hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else row.get("metadata_json", {}).get("original_sha256")
        if digest and digest in hashes:
            duplicates.append(row["id"])
            continue
        if digest:
            hashes.add(digest)
        categories[types.get(row["asset_type"], "unclassified")] += 1
    return {"total": sum(categories.values()), **{k: categories[k] for k in
            ("exterior", "interior", "banner", "color_specific", "technical", "lifestyle", "unclassified")},
            "duplicate_ids": duplicates}


def generate(data=ROOT / "data"):
    vehicles = read(data, "normalized/vehicles.json", "vehicles", [])
    variants = read(data, "normalized/variants.json", "variants", [])
    facts = read(data, "normalized/facts.json", "facts", [])
    features = read(data, "normalized/features.json", "features", [])
    colors = read(data, "normalized/colors.json", "colors", [])
    prices = read(data, "normalized/prices.json", "prices", [])
    policies = read(data, "normalized/warranties.json", "warranties", [])
    maintenance = read(data, "normalized/maintenance.json", "schedules", [])
    assets = read(data, "normalized/assets.json", "assets", [])
    sources = read(data, "normalized/sources.json", "sources", [])
    source_map = {s["source_id"]: s for s in sources}
    archived_source_ids = set()
    for path in (data / "raw").rglob("*.json"):
        capture = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(capture, dict) and capture.get("source_id"):
            archived_source_ids.add(capture["source_id"])

    def inspected_evidence(rows):
        return inspect_evidence(rows, data, source_map, archived_source_ids)
    research = read(data, "raw/vinfast/completion/reviewed_enrichment.json", "research_results", [])
    by_variant, models = [], []
    # Source-backed feature facts are evidence of a normalization gap.
    from scripts.data_pipeline.feature_taxonomy import FEATURE_TAXONOMY
    feature_fields = {k: v["fields"] for k, v in FEATURE_TAXONOMY.items()}
    for row in features:
        feature_fields.setdefault(row["feature_id"], [])
    registry = list(FIELD_UNITS) + ["feature." + key for key in sorted(feature_fields)]
    for variant in variants:
        vid, model = variant["variant_id"], variant["vehicle_id"]
        vf = inspected_evidence([f for f in facts if f["variant_id"] == vid])
        cells = []
        for field in registry:
            evidence = [f for f in vf if canonical_field(f["field"]) == field]
            state = evidence_state(evidence)
            if field.startswith("feature."):
                key = field.removeprefix("feature.")
                availability = [f["availability"][vid] for f in features if f["feature_id"] == key and vid in f.get("availability", {})]
                evidence = inspected_evidence([{**s, "value": s.get("value", s.get("available"))} for s in availability])
                state = evidence_state(evidence)
                source_rows = [f for f in vf if f["field"] in feature_fields[key] and f.get("value") is not None]
                if state == "MISSING_SOURCE" and source_rows:
                    state, evidence = "NOT_NORMALIZED", source_rows
            elif field == "list_price_vnd":
                evidence = inspected_evidence([{**p, "value": p.get("list_vnd")} for p in prices if p["variant_id"] == vid])
                state = evidence_state(evidence)
            elif field == "colors":
                evidence = inspected_evidence([{**c, "value": c.get("display_name")} for c in colors if vid in c.get("available_variants", [])])
                # Different color choices are not contradictory scalar values.
                state = "CONFLICT" if any(c.get("verification_status") == "CONFLICT" for c in evidence) else "VERIFIED" if any(evidence_state([c]) == "VERIFIED" for c in evidence) else "UNVERIFIED" if evidence else "MISSING_SOURCE"
            elif field in {"vehicle_warranty", "battery_warranty"}:
                evidence = [{**p, "value": p[field], "verification_status": p.get("verification_by_field", {}).get(field, p.get("verification_status"))}
                            for p in policies if model in p.get("vehicle_ids", []) and p.get(field) is not None
                            and any(v is not None for v in p[field].values())]
                evidence = inspected_evidence(evidence)
                # Usage types are contextual policies, not competing candidates.
                state = "VERIFIED" if evidence and all(evidence_state([p]) == "VERIFIED" for p in evidence) else "UNVERIFIED" if evidence else "MISSING_SOURCE"
            elif field == "maintenance_schedule":
                evidence = inspected_evidence([{**p, "value": p.get("interval_km")} for p in maintenance if model in p.get("vehicle_ids", [])])
                state = evidence_state(evidence)
                if not evidence:
                    # Generic knowledge chunks may have broad retrieval scopes;
                    # they do not establish model-specific schedule applicability.
                    docs = read(data, "knowledge/documents.json", "documents", [])
                    evidence = [d for d in docs if "maintenance" in str(d).lower()
                                and model in d.get("explicit_applicable_vehicle_ids", [])]
                    if evidence:
                        state = "NOT_NORMALIZED"
            if variant.get("status") == "SUPERSEDED":
                state = "SUPERSEDED"
            matching_research = [r for r in research if r["vehicle_id"] == model and r["field"] == field and (not r.get("variant_id") or r["variant_id"] == vid)]
            if state == "MISSING_SOURCE" and any(r["state"] == "NOT_NORMALIZED" for r in matching_research):
                state = "NOT_NORMALIZED"
            cells.append({"field": field, "unit": FIELD_UNITS.get(field), "state": state,
                          "priority": priority(field), "evidence": evidence, "research": matching_research})
        by_variant.append({"vehicle_id": model, "variant_id": vid, "status": variant.get("status"),
                           **summary(cells), "fields": cells})
    for vehicle in vehicles:
        rows = [r for r in by_variant if r["vehicle_id"] == vehicle["vehicle_id"]]
        cells = [c for r in rows for c in r["fields"]]
        model_fields = []
        for name in registry:
            values = [c for c in cells if c["field"] == name]
            active = [c for c in values if c["state"] != "SUPERSEDED"]
            states = {c["state"] for c in active}
            # Full coverage requires every applicable edition. Preserve the breakdown.
            state = next((s for s in ("CONFLICT", "NOT_NORMALIZED", "MISSING_SOURCE", "UNVERIFIED", "VERIFIED", "NOT_APPLICABLE") if s in states), "SUPERSEDED")
            model_fields.append({"field": name, "state": state, "variant_states": {r["variant_id"]: next(c["state"] for c in r["fields"] if c["field"] == name) for r in rows}})
        models.append({"vehicle_id": vehicle["vehicle_id"], "status": vehicle["status"],
                       "coverage_class": "LOW_COVERAGE_EARLY_PUBLIC_DATA" if vehicle["vehicle_id"].startswith("lac_hong") else "CATALOG",
                       **summary(cells), "fields": model_fields, "images": image_coverage(assets, vehicle["vehicle_id"]),
                       "variant_ids": [r["variant_id"] for r in rows]})
    return {"generated_at": datetime.now(UTC).isoformat(), "method": "Verified/applicable canonical variant cells; NOT_APPLICABLE and SUPERSEDED excluded. Model percentages aggregate variant cells. VERIFIED additionally requires a locally available capture; this is not a replacement for semantic evidence audit. Missing source is inventory-scoped; retained claims whose captures are unavailable are UNVERIFIED, not MISSING_SOURCE.",
            "registry": registry, "summary": summary([c for r in by_variant for c in r["fields"]]),
            "inventory": {"models": len(vehicles), "variants": len(variants), "facts": len(facts), "features": len(features), "colors": len(colors), "assets": len(assets),
                          "unavailable_source_captures": [s["source_id"] for s in sources if s.get("raw_capture") and not (data / s["raw_capture"]).exists()]},
            "models": models, "variants": by_variant}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", default="data/quality/completeness.json")
    args = parser.parse_args()
    report = generate()
    Path(args.output).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in report["summary"].items() if k != "remaining_priority_fields"}))


if __name__ == "__main__":
    main()
