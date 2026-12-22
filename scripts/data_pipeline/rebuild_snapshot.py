"""Rebuild factual collections from available raw inputs and report removed claims."""
import hashlib
import json
from datetime import UTC, datetime

from PIL import Image

from scripts.data_pipeline.normalize_completion import DATA, ROOT, read, write
from scripts.data_pipeline.snapshot_provenance import inventory, source_path, valid_row, validate


def rebuild():
    stamp = datetime.now(UTC).isoformat()
    before_path = DATA / "quality/snapshot_previous_normalized.json"
    before = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (DATA / "normalized").glob("*.json")}
    if not before_path.exists():
        write("quality/snapshot_previous_normalized.json", before)
    else:
        before = read("quality/snapshot_previous_normalized.json")
    raw_sources = inventory()
    old_sources = {s["source_id"]: s for s in before["sources"]["sources"]}
    stale = []

    def inspect(value, location):
        if isinstance(value, list):
            for index, item in enumerate(value):
                inspect(item, f"{location}[{index}]")
        elif isinstance(value, dict):
            if value.get("source_id") and not valid_row(value, {**old_sources, **raw_sources}):
                stale.append({"location": location, "source_id": value["source_id"],
                              "variant_id": value.get("variant_id"), "field": value.get("field"),
                              "previous_state": value.get("verification_status"), "reason": "missing_raw_source_or_locator"})
            for key, item in value.items():
                inspect(item, location + "." + key)

    for name, doc in before.items():
        inspect(doc, name)
    write("quality/snapshot_stale_provenance.json", {"generated_at": stamp, "rows": stale})
    # Catalog identities and feature vocabulary are not factual evidence.
    for name in ("vehicles", "variants"):
        doc = before[name]
        for row in doc[name]:
            row["source_ids"] = []
            if name == "variants":
                for key in ("seat_count", "source_edition", "battery_kwh", "range_km"):
                    row.pop(key, None)
        write(f"normalized/{name}.json", doc)
    variants = read("normalized/variants.json")["variants"]
    features = before["features"]
    for row in features["features"]:
        row["availability"] = {}
    write("normalized/features.json", features)
    for name in ("facts", "colors", "assets", "prices"):
        write(f"normalized/{name}.json", {name: []})
    write("normalized/sources.json", {"sources": list(raw_sources.values())})
    specs = [{"variant_id": v["variant_id"], "vehicle_id": v["vehicle_id"], "source_ids": [],
              **{k: {} for k in ("dimensions", "powertrain", "range", "battery", "charging", "price")}} for v in variants]
    write("processed/specifications.json", {"specifications": specs})
    # Existing transcribers need identity placeholders, never prior price values.
    write("normalized/prices.json", {"prices": [{"variant_id": v["variant_id"], "list_vnd": None,
          "price_id": "price_" + v["variant_id"], "verification_status": "MISSING_SOURCE"} for v in variants]})
    write("processed/prices.json", read("normalized/prices.json"))
    write("processed/colors.json", {"colors": []})
    # Colors are reconstructed by current official-source normalizers below.
    write("normalized/assets.json", {"assets": []})
    from scripts.data_pipeline.reconcile_official_2026 import main as official
    from scripts.data_pipeline.normalize_showroom import normalize as showroom
    from scripts.data_pipeline.reconcile_warranty import main as warranties
    from scripts.data_pipeline.normalize_completion import main as features_main
    from scripts.data_pipeline.normalize_completion_evidence import normalize as completion
    from scripts.data_pipeline.normalize_completion_enrichment import main as enrichment
    official()
    if (DATA / "raw/vinfast/vf6/faq.json").is_file():
        from scripts.data_pipeline.reconcile_vf6_faq import main as vf6_faq
        vf6_faq()
    official_facts = read("normalized/facts.json")["facts"]
    showroom()
    from scripts.data_pipeline.normalize_completion_evidence import merge_fact
    doc = read("normalized/facts.json")
    index = {(f["variant_id"], f["field"]): f for f in doc["facts"]}
    for fact in official_facts:
        identity = (fact["variant_id"], fact["field"])
        current = index.get(identity)
        if current and current.get("value") == fact.get("value"):
            # Owner-selected comparison snapshot wins identical corroborated
            # values; the direct FAQ/brochure row stays as corroboration.
            prior = [s for s in current.get("corroborating_sources", []) if s != fact["source_id"]]
            if fact["source_id"] != current.get("source_id"):
                prior.append(fact["source_id"])
            index[identity] = {**current, "corroborating_sources": prior}
        else:
            index[identity] = merge_fact(current, fact)
    doc["facts"] = list(index.values())
    write("normalized/facts.json", doc)
    warranties()
    features_main()
    completion()
    enrichment()
    from scripts.data_pipeline.normalize_snapshot_specs import main as snapshot_specs
    snapshot_specs()
    sources = {s["source_id"]: s for s in read("normalized/sources.json")["sources"]}
    # Transcribers predating the snapshot contract omitted the raw registry path.
    for sid, source in raw_sources.items():
        sources[sid] = {**sources.get(sid, {}), **source}
    sources = {sid: source for sid, source in sources.items() if source_path(source)}
    capture_dates = {}
    for manifest in (DATA / "raw").rglob("captures.json"):
        for capture in json.loads(manifest.read_text(encoding="utf-8")).get("captures", []):
            if not capture.get("error") and capture.get("path"):
                capture_dates[capture["path"]] = capture.get("captured_at")
    reviewed_stamp = read("raw/vinfast/completion/web_research_capture.json").get("captured_at")
    if reviewed_stamp:
        reviewed_stamp = datetime.strptime(reviewed_stamp, "%Y-%m-%d %H:%M:%S UTC").replace(tzinfo=UTC).isoformat()
    for source in sources.values():
        path = source.get("original_capture") or source.get("raw_capture")
        if path in capture_dates:
            source["captured_at"] = capture_dates[path]
        elif path == "raw/vinfast/completion/reviewed_enrichment.json":
            source["captured_at"] = reviewed_stamp
        elif source["source_id"].startswith("src_completion_"):
            source["captured_at"] = None
    for name in ("facts", "colors", "prices"):
        doc = read(f"normalized/{name}.json")
        doc[name] = [row for row in doc[name] if valid_row(row, sources)]
        for row in doc[name]:
            row["captured_at"] = sources[row["source_id"]].get("captured_at")
            row.pop("provenance_history", None)
            if row.get("candidates"):
                row["candidates"] = [c for c in row["candidates"] if valid_row(c, sources)]
        write(f"normalized/{name}.json", doc)
    features = read("normalized/features.json")
    for row in features["features"]:
        row["availability"] = {vid: state for vid, state in row["availability"].items() if valid_row(state, sources)}
        for state in row["availability"].values():
            state["captured_at"] = sources[state["source_id"]].get("captured_at")
    write("normalized/features.json", features)
    # Regenerate policy locators/timestamps from the current retained policy captures.
    policies = read("normalized/warranties.json")
    for row in policies["warranties"]:
        row["source_locator"] = {"capture": sources[row["source_id"]]["raw_capture"], "sections": row["source_locator"]}
        row["captured_at"] = sources[row["source_id"]].get("captured_at")
    for key in ("charging_policy", "registration_incentive"):
        row = policies[key]
        if row.get("verification_status") == "VERIFIED":
            row["source_locator"] = {"capture": sources[row["source_id"]]["raw_capture"], "sections": row["source_locator"]}
        else:
            row.pop("source_id", None)
    write("normalized/warranties.json", policies)
    # Current bytes define image metadata; stale page provenance cannot verify assets.
    assets, hashes = [], set()
    for asset in read("normalized/assets.json")["assets"]:
        metadata = asset["metadata_json"]
        if metadata.get("source_id") not in sources:
            continue
        path = ROOT / "frontend/public" / asset["url"].lstrip("/")
        if not path.is_file():
            continue
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        identity = (asset["vehicle_id"], digest)
        if identity in hashes:
            continue
        hashes.add(identity)
        with Image.open(path) as image:
            metadata.update(width=image.width, height=image.height, bytes=path.stat().st_size, content_sha256=digest)
        metadata["source_capture"] = sources[metadata["source_id"]].get("raw_capture")
        assets.append(asset)
    write("normalized/assets.json", {"assets": assets})
    # Drop stale knowledge chunks rather than allowing deleted sources into retrieval.
    docs = read("knowledge/documents.json")
    docs["documents"] = [d for d in docs["documents"] if d.get("source_id") in sources and
                         source_path(sources[d["source_id"]])]
    doc_ids = {d["document_id"] for d in docs["documents"]}
    chunks = read("knowledge/chunks.json")
    chunks["chunks"] = [c for c in chunks["chunks"] if c.get("document_id") in doc_ids and c.get("source_id") in sources]
    write("knowledge/documents.json", docs)
    write("knowledge/chunks.json", chunks)
    for name in ("vehicles", "variants"):
        doc = read(f"normalized/{name}.json")
        for row in doc[name]:
            related_variants = {row["variant_id"]} if name == "variants" else {v["variant_id"] for v in variants if v["vehicle_id"] == row["vehicle_id"]}
            refs = {f["source_id"] for f in read("normalized/facts.json")["facts"] if f["variant_id"] in related_variants}
            refs.update(state["source_id"] for f in features["features"] for vid, state in f["availability"].items() if vid in related_variants)
            refs.update(p["source_id"] for p in read("normalized/prices.json")["prices"] if p["variant_id"] in related_variants)
            row["source_ids"] = sorted(refs)
        write(f"normalized/{name}.json", doc)
    write("normalized/sources.json", {"sources": list(sources.values())})
    for name in ("features", "colors", "prices", "sources", "warranties", "vehicles", "variants"):
        write(f"processed/{name}.json", read(f"normalized/{name}.json"))
    # Specifications are generated projections; old nested scalar values never survive.
    from scripts.data_pipeline.reconcile_official_2026 import SPEC_PATHS
    facts = read("normalized/facts.json")["facts"]
    for spec in specs:
        for fact in (f for f in facts if f["variant_id"] == spec["variant_id"] and f["field"] in SPEC_PATHS):
            section, key = SPEC_PATHS[fact["field"]]
            spec[section][key] = fact["value"] if fact["verification_status"] == "VERIFIED" else None
            spec["source_ids"].append(fact["source_id"])
        spec["source_ids"] = sorted(set(spec["source_ids"]))
    write("processed/specifications.json", {"specifications": specs})
    errors = validate()
    if errors:
        raise ValueError("\n".join(errors))
    available = {(f["variant_id"], f["field"]) for f in facts}
    missing = [{"variant_id": f["variant_id"], "vehicle_id": f["vehicle_id"], "field": f["field"],
                "state": "MISSING_SOURCE", "previous_source_id": f["source_id"]}
               for f in before["facts"]["facts"] if (f["variant_id"], f["field"]) not in available]
    report = {"generated_at": stamp, "stale_reference_count": len(stale), "removed_fact_count": len(missing),
              "missing_source_facts": missing, "retained_facts": len(facts), "assets": len(assets), "verified_source_errors": errors,
              "product_specs": "Not required: canonical facts plus source-linked spec_groups remain pipeline inputs"}
    write("quality/snapshot_rebuild.json", report)
    from scripts.data_pipeline.run_pipeline import validate_data, generate_quality_report
    result = validate_data()
    if not result["valid"]:
        raise ValueError(result["errors"])
    from scripts.data_pipeline.build_serving_catalog import build
    write("catalog/catalog_normalized.json", build())
    generate_quality_report()
    print(json.dumps({k: v for k, v in report.items() if k != "missing_source_facts"}))


if __name__ == "__main__":
    rebuild()
