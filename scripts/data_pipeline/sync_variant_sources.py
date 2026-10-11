"""Keep derived copies in step with normalized facts after any fact/feature import.

1. Attach every source a variant's facts and feature states cite to that variant's
   source_ids (the audit treats a missing one as a cross-vehicle reference).
2. Mirror scalar facts into processed/specifications.json, the copy the audit compares.
"""
from scripts.data_pipeline.normalize_showroom import read, write


def main():
    variants_doc = read("normalized/variants.json")
    variants = {v["variant_id"]: v for v in variants_doc["variants"]}
    cited = {vid: [] for vid in variants}
    for fact in read("normalized/facts.json")["facts"]:
        if fact.get("source_id") and fact["variant_id"] in cited:
            cited[fact["variant_id"]].append(fact["source_id"])
    for feature in read("normalized/features.json")["features"]:
        for vid, state in feature["availability"].items():
            if state.get("source_id") and vid in cited:
                cited[vid].append(state["source_id"])
    added = 0
    for vid, sources in cited.items():
        before = variants[vid].get("source_ids", [])
        merged = list(dict.fromkeys(before + sources))
        added += len(merged) - len(before)
        variants[vid]["source_ids"] = merged
    write("normalized/variants.json", variants_doc)
    print(f"attached {added} cited sources to variants")

    from scripts.data_pipeline.reconcile_official_2026 import SPEC_PATHS
    specs_doc = read("processed/specifications.json")
    specs = {s["variant_id"]: s for s in specs_doc["specifications"]}
    synced = 0
    for fact in read("normalized/facts.json")["facts"]:
        if fact["field"] not in SPEC_PATHS or fact["variant_id"] not in variants:
            continue
        section, field = SPEC_PATHS[fact["field"]]
        spec = specs.setdefault(fact["variant_id"], {"variant_id": fact["variant_id"], "vehicle_id": variants[fact["variant_id"]]["vehicle_id"]})
        if spec.setdefault(section, {}).get(field) != fact["value"]:
            spec[section][field] = fact["value"]
            synced += 1
    specs_doc["specifications"] = list(specs.values())
    write("processed/specifications.json", specs_doc)
    print(f"synced {synced} processed specification values")


if __name__ == "__main__":
    main()
