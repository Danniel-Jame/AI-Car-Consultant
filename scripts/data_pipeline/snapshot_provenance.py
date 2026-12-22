"""Resolve provenance against the current raw snapshot, never against a URL alone."""
import hashlib
import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "data"


def raw_file(data, value):
    if not isinstance(value, str):
        return None
    value = value.replace("\\", "/").removeprefix("data/")
    path = (data / value).resolve()
    return path if path.is_relative_to((data / "raw").resolve()) and path.is_file() else None


def inventory(data=DATA):
    found = {}
    reviewed = set()
    for path in sorted((data / "raw").rglob("*.json")):
        if "prior_snapshot" in path.parts:
            continue
        document = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(document, dict) and document.get("source_id") and document.get("url"):
            found[document["source_id"]] = {"source_id": document["source_id"], "url": document["url"],
                "title": document["source_id"], "raw_capture": str(path.relative_to(data)).replace("\\", "/"),
                "captured_at": document.get("captured_at", document.get("retrieved_at")), "status": "ARCHIVED_EVIDENCE"}
            if isinstance(document.get("sections"), list):
                # Reviewed extractions are the machine-checkable evidence that
                # verify_snapshot_evidence understands; a legacy manifest row
                # for the same source must not rebind them to stale HTML/PDF.
                reviewed.add(document["source_id"])
    comparison = data / "raw/vinfast/general/comparison_data.json"
    if comparison.is_file():
        found["src_vinfast_compare_dataset_2026"] = {"source_id": "src_vinfast_compare_dataset_2026",
            "url": "https://shop.vinfastauto.com/vn_vi/so-sanh-xe-vinfast", "title": "Official comparison snapshot",
            "raw_capture": "raw/vinfast/general/comparison_data.json", "captured_at": None,
            "source_context": "Snapshot dated 2026-10-01; exact capture time unavailable", "status": "ARCHIVED_EVIDENCE"}
    manifest = data / "raw/vinfast/archive_manifest.json"
    if manifest.is_file():
        for entry in json.loads(manifest.read_text(encoding="utf-8")).get("archives", []):
            path = raw_file(data, entry.get("path"))
            if path and hashlib.sha256(path.read_bytes()).hexdigest() == entry.get("sha256"):
                sid = entry["source_id"]
                if "prior_snapshot" in path.parts:
                    sid = "src_prior_" + entry["sha256"][:20]
                if sid in reviewed:
                    continue
                found[sid] = {"source_id": sid, "url": entry["url"], "title": sid,
                    "raw_capture": entry["path"], "sha256": entry["sha256"],
                    "captured_at": entry.get("retrieved_at"), "status": "ARCHIVED_EVIDENCE"}
    return found


def source_path(source, data=DATA):
    # An explicit primary artifact takes precedence over an extracted derivative.
    for field in ("original_capture", "raw_capture"):
        if source.get(field):
            path = raw_file(data, source[field])
            if path and source.get("sha256") and hashlib.sha256(path.read_bytes()).hexdigest() != source["sha256"]:
                return None
            return path
    return None


def valid_row(row, sources, data=DATA):
    source = sources.get(row.get("source_id"))
    if not source or not source_path(source, data):
        return False
    locator = row.get("source_locator")
    if not locator:
        return False
    if isinstance(locator, dict):
        for field in ("original", "capture"):
            if locator.get(field) and not raw_file(data, locator[field]):
                return False
    return True


def audit_document(document, sources, data=DATA, prefix=""):
    errors = []
    if isinstance(document, list):
        for index, item in enumerate(document):
            errors.extend(audit_document(item, sources, data, f"{prefix}[{index}]"))
    elif isinstance(document, dict):
        if document.get("verification_status", "").upper() == "VERIFIED" and not valid_row(document, sources, data):
            errors.append(f"{prefix}: VERIFIED row has missing raw source/locator {document.get('source_id')}; rebuild from current snapshot")
        for key, value in document.items():
            errors.extend(audit_document(value, sources, data, f"{prefix}.{key}"))
    return errors


def validate(data=DATA):
    sources = {s["source_id"]: s for s in json.loads((data / "normalized/sources.json").read_text(encoding="utf-8"))["sources"]}
    errors = []
    for path in sorted((data / "normalized").glob("*.json")):
        errors.extend(audit_document(json.loads(path.read_text(encoding="utf-8")), sources, data, path.name))
    from scripts.data_pipeline.verify_snapshot_evidence import match
    for name in ("facts", "prices", "colors", "features"):
        path = data / "normalized" / (name + ".json")
        if not path.exists():
            continue
        for row in json.loads(path.read_text(encoding="utf-8"))[name]:
            if name == "features":
                for vid, state in row.get("availability", {}).items():
                    if state.get("verification_status") == "VERIFIED" and not match(state, sources, name, row["feature_id"], vid, data):
                        errors.append(f"features:{row['feature_id']}/{vid}: value differs from current raw evidence")
            elif row.get("verification_status") == "VERIFIED" and not match(row, sources, name, data=data):
                errors.append(f"{name}:{row.get('fact_id', row.get('price_id', row.get('color_id')))}: value differs from current raw evidence")
    return errors
