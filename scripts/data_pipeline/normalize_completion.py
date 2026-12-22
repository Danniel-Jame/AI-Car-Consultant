"""Normalize reviewed direct-source features without model-to-model inference."""
import copy
import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path

from scripts.data_pipeline.feature_taxonomy import canonical_feature, FEATURE_CATEGORIES

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
CAPTURE = "raw/vinfast/completion/reviewed_features.json"


def read(path):
    return json.loads((DATA / path).read_text(encoding="utf-8"))


def write(path, doc):
    (DATA / path).write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def normalize_features(features, documents, variants, captured_at):
    result = copy.deepcopy(features)
    index = {canonical_feature(f["feature_id"]): f for f in result}
    if len(index) != len(result):
        raise ValueError("Duplicate canonical feature keys; reconcile candidates before normalization")
    variant_map = {v["variant_id"]: v for v in variants}
    for doc in documents:
        for item in doc["features"]:
            key = canonical_feature(item["key"])
            feature = index.get(key)
            if feature is None:
                feature = {"feature_id": key, "display_name": item["name"], "category": item["category"], "availability": {}}
                index[key] = feature
                result.append(feature)
            feature["feature_key"] = key
            feature["display_name_vi"] = feature["display_name"]
            if feature["category"] == "unclassified":
                feature["category"] = item["category"]
            for variant_id in doc["variant_ids"]:
                if variant_map[variant_id]["vehicle_id"] != doc["vehicle_id"]:
                    raise ValueError(f"Cross-model feature applicability: {key}/{variant_id}")
                state = {"available": item["value"] if isinstance(item["value"], bool) else True,
                         "value": item["value"], "unit": None, "verification_status": "VERIFIED",
                         "source_id": doc["source_id"], "captured_at": captured_at,
                         "source_locator": {"capture": CAPTURE, "original": "raw/vinfast/completion/" + doc["original"],
                                            "page": item["page"], "section": item["text"]},
                         "applicability": "variant-specific", "variant_ids": [variant_id],
                         "equipment": item.get("equipment", "standard"), "source_display_text": item["text"],
                         "source_context": doc["edition"]}
                old = feature["availability"].get(variant_id)
                if old and old.get("verification_status") == "CONFLICT":
                    continue
                if old and old.get("verification_status") == "VERIFIED" and old.get("available") != state["available"]:
                    state = {**state, "available": None, "value": None, "verification_status": "CONFLICT", "candidates": [old, state]}
                feature["availability"][variant_id] = state
    return result


def main():
    from pypdf import PdfReader
    capture = read(CAPTURE)
    stamp = datetime.now(UTC).isoformat()
    sources_doc = read("normalized/sources.json")
    sources = {s["source_id"]: s for s in sources_doc["sources"]}
    for doc in capture["documents"]:
        original = DATA / "raw/vinfast/completion" / doc["original"]
        pages = PdfReader(original).pages
        for item in doc["features"]:
            if " ".join(item["text"].split()) not in " ".join(pages[item["page"] - 1].extract_text().split()):
                raise ValueError(f"Reviewed feature lacks exact PDF evidence: {doc['source_id']}/{item['key']}")
        sources[doc["source_id"]] = {"source_id": doc["source_id"], "url": doc["url"], "title": doc["edition"],
                                     "source_type": "official_brochure", "raw_capture": CAPTURE,
                                     "original_capture": "raw/vinfast/completion/" + doc["original"],
                                     "sha256": hashlib.sha256(original.read_bytes()).hexdigest(), "captured_at": stamp, "status": "ARCHIVED_EVIDENCE"}
    features_doc = read("normalized/features.json")
    variants_doc = read("normalized/variants.json")
    features_doc["features"] = normalize_features(features_doc["features"], capture["documents"], variants_doc["variants"], stamp)
    for feature in features_doc["features"]:
        feature["feature_key"] = canonical_feature(feature["feature_id"])
        feature["display_name_vi"] = feature["display_name"]
        feature["category"] = FEATURE_CATEGORIES.get(feature["feature_key"], feature["category"])
        for variant_id, state in feature["availability"].items():
            state.setdefault("variant_ids", [variant_id])
            state.setdefault("applicability", "variant-specific")
            state.setdefault("unit", None)
            state.setdefault("captured_at", state.get("retrieved_at"))
    for variant in variants_doc["variants"]:
        for doc in capture["documents"]:
            if variant["variant_id"] in doc["variant_ids"]:
                variant["source_ids"] = list(dict.fromkeys(variant.get("source_ids", []) + [doc["source_id"]]))
    sources_doc["sources"] = list(sources.values())
    write("normalized/sources.json", sources_doc)
    write("normalized/variants.json", variants_doc)
    write("normalized/features.json", features_doc)
    # Processed is a compatibility artifact; normalized remains authoritative.
    write("processed/features.json", features_doc)
    write("processed/sources.json", sources_doc)
    print(json.dumps({"reviewed_documents": len(capture["documents"]), "feature_keys": len(features_doc["features"])}))


if __name__ == "__main__":
    main()
