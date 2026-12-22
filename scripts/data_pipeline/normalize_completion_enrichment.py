"""Normalize reviewed historical colors, charging conflicts and recovered images."""
import hashlib
import json
import shutil
from datetime import UTC, datetime

from PIL import Image

from scripts.data_pipeline.normalize_completion import DATA, ROOT, read, write
from scripts.data_pipeline.normalize_completion_evidence import merge_fact

CAPTURE = "raw/vinfast/completion/reviewed_enrichment.json"


def main():
    stamp = datetime.now(UTC).isoformat()
    capture = read(CAPTURE)
    sources_doc = read("normalized/sources.json")
    sources = {s["source_id"]: s for s in sources_doc["sources"]}
    colors_doc = read("normalized/colors.json")
    colors = {c["color_id"]: c for c in colors_doc["colors"]}
    prior_rows = {c["color_id"]: c for c in read("raw/vinfast/completion/prior_color_rows.json")["colors"]}
    facts_doc = read("normalized/facts.json")
    facts = {(f["variant_id"], f["field"]): f for f in facts_doc["facts"]}
    for source in capture["sources"]:
        sources[source["source_id"]] = {k: v for k, v in source.items() if k not in {"colors", "facts"}}
        sources[source["source_id"]].update(raw_capture=CAPTURE, captured_at=stamp, source_type="reviewed_official_web_extraction", status="ARCHIVED_EVIDENCE")
        for color in source.get("colors", []):
            key = color["vehicle_id"] + "_" + color["name"].lower().replace(" ", "_")
            previous = colors.get(key)
            history = list((previous or {}).get("provenance_history", []))
            if key in prior_rows and not any(p.get("source_id") == prior_rows[key].get("source_id") for p in history):
                history.append(prior_rows[key])
            if previous and previous.get("source_id") != source["source_id"]:
                history.append({k: v for k, v in previous.items() if k != "provenance_history"})
            colors[key] = {"color_id": key, "vehicle_id": color["vehicle_id"], "display_name": color["name"],
                           "type": color["type"], "color_type": color["type"], "hex": None, "unit": None,
                           "image_url": color["image_url"], "available_variants": color["variant_ids"],
                           "source_id": source["source_id"], "source_locator": {"capture": CAPTURE, "section": color["section"]},
                           "verification_status": "VERIFIED", "captured_at": stamp, "source_context": source["source_context"], "provenance_history": history}
        for fact in source.get("facts", []):
            candidate = {**fact, "fact_id": fact["variant_id"] + "_" + fact["field"], "verification_status": "VERIFIED",
                         "origin": "CRAWLED_OFFICIAL", "source_id": source["source_id"],
                         "source_locator": {"capture": CAPTURE, "section": fact["section"]}, "source_context": source["source_context"],
                         "retrieved_at": stamp, "captured_at": stamp, "effective_from": None, "measurement_standard": None,
                         "variant_applicability": [fact["variant_id"]]}
            identity = (fact["variant_id"], fact["field"])
            old = facts.get(identity)
            if old and any(c.get("source_id") == source["source_id"] for c in old.get("candidates", [])):
                continue
            facts[identity] = merge_fact(old, candidate)
    assets_doc = read("normalized/assets.json")
    for name, kind in (("nerio_banner.webp", "VEHICLE_DETAIL_HERO"), ("nerio_exterior.png", "CATALOG_PRIMARY")):
        original = DATA / "raw/vinfast/completion" / name
        digest = hashlib.sha256(original.read_bytes()).hexdigest()
        if any(a["vehicle_id"] == "nerio_green" and a["metadata_json"].get("original_sha256") == digest for a in assets_doc["assets"]):
            continue
        destination = ROOT / "frontend/public/vehicles/crawl/nerio_green" / (digest[:16] + original.suffix)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(original, destination)
        from scripts.data_pipeline.capture_completion_sources import URLS
        with Image.open(original) as image:
            width, height = image.size
        assets_doc["assets"].append({"id": "nerio-" + digest[:16], "vehicle_id": "nerio_green", "asset_type": kind,
            "url": "/vehicles/crawl/nerio_green/" + destination.name, "format": original.suffix.lstrip("."),
            "color_code": None, "is_primary": kind == "CATALOG_PRIMARY", "sort_order": len(assets_doc["assets"]),
            "metadata_json": {"vehicle_id": "nerio_green", "source_id": "src_completion_nerio_page", "source_url": URLS[name],
                              "source_capture": "raw/vinfast/completion/nerio.html", "original_sha256": digest,
                              "content_sha256": digest, "captured_at": stamp, "width": width, "height": height,
                              "bytes": original.stat().st_size, "alt_text": "Nerio Green", "provenance": "official_download"}})
    sources_doc["sources"] = list(sources.values())
    colors_doc["colors"] = list(colors.values())
    facts_doc["facts"] = list(facts.values())
    from scripts.data_pipeline.normalize_completion_evidence import ensure_single_primary
    ensure_single_primary(assets_doc["assets"])
    write("normalized/sources.json", sources_doc)
    write("processed/sources.json", sources_doc)
    write("normalized/colors.json", colors_doc)
    write("processed/colors.json", colors_doc)
    write("normalized/facts.json", facts_doc)
    write("normalized/assets.json", assets_doc)
    print(json.dumps({"colors": len(colors), "assets": len(assets_doc["assets"])}))


if __name__ == "__main__":
    main()
