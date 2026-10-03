"""Apply completion evidence, preserving contested and announced candidates."""
import copy
import hashlib
import html
import json
import re
from datetime import UTC, datetime
from pathlib import Path

from scripts.data_pipeline.normalize_completion import DATA, read, write


def merge_fact(old, candidate):
    if old and old.get("verification_status") in {"CONFLICT", "CONFLICTED"}:
        retained = copy.deepcopy(old)
        retained["candidates"] = retained.get("candidates", []) + [candidate]
        retained["verification_status"], retained["value"] = "CONFLICT", None
        return retained
    if old and old.get("value") is not None and old.get("value") != candidate["value"]:
        return {**candidate, "value": None, "verification_status": "CONFLICT", "candidates": [old, candidate]}
    return {**(old or {}), **candidate}


def ensure_single_primary(assets):
    """Exactly one CATALOG_PRIMARY per vehicle: the largest shot wins."""
    by_vehicle = {}
    for asset in assets:
        if asset.get("asset_type") == "CATALOG_PRIMARY":
            by_vehicle.setdefault(asset.get("vehicle_id"), []).append(asset)

    def area(a):
        meta = a.get("metadata_json") or {}
        w, h = meta.get("width"), meta.get("height")
        return (w * h) if isinstance(w, (int, float)) and isinstance(h, (int, float)) else -1

    for rows in by_vehicle.values():
        rows.sort(key=lambda a: (area(a), bool(a.get("is_primary")), -(a.get("sort_order") or 0)), reverse=True)
        for index, asset in enumerate(rows):
            asset["is_primary"] = index == 0


def normalize():
    # Paths are intentionally centralized at the canonical normalized owner.
    stamp = datetime.now(UTC).isoformat()
    facts_doc = read("normalized/facts.json")
    facts = {(f["variant_id"], f["field"]): f for f in facts_doc["facts"]}
    sources_doc = read("normalized/sources.json")
    sources = {s["source_id"]: s for s in sources_doc["sources"]}
    sources["src_completion_nerio_page"] = {
        "source_id": "src_completion_nerio_page", "url": "https://shop.vinfastauto.com/vn_vi/nerio-green.html",
        "title": "Nerio Green official product page captured in completion pass",
        "raw_capture": "raw/vinfast/completion/nerio.html", "captured_at": stamp,
        "source_type": "official_product_page", "status": "ARCHIVED_EVIDENCE"}
    nerio = (DATA / "raw/vinfast/completion/nerio.html").read_text(encoding="utf-8")
    fields = {"battery_usable_kwh": ("Dung lượng pin khả dụng", "41,9 kWh", 41.9, "kWh"),
              "dc_max_kw": ("Công suất sạc nhanh DC tối đa", "60 kW", 60, "kW"),
              "fast_charge_10_70_min": ("Thời gian nạp pin", "27 phút (10%-70%)", 27, "min")}
    for field, (label, display, value, unit) in fields.items():
        if not re.search(r"<label>" + re.escape(label) + r"</label>\s*<span>" + re.escape(display) + r"</span>", nerio):
            raise ValueError(f"Nerio official page evidence changed: {field}")
        variant_id = "nerio_green_gk1dv"
        candidate = {"fact_id": f"{variant_id}_{field}", "vehicle_id": "nerio_green", "variant_id": variant_id,
                     "field": field, "value": value, "unit": unit, "verification_status": "VERIFIED",
                     "origin": "CRAWLED_OFFICIAL", "source_id": "src_completion_nerio_page",
                     "source_locator": {"capture": "raw/vinfast/completion/nerio.html", "section": label},
                     "retrieved_at": stamp, "captured_at": stamp, "effective_from": None,
                     "variant_applicability": [variant_id], "measurement_standard": None,
                     "measurement_assumptions": {"soc_start_pct": 10, "soc_end_pct": 70} if field == "fast_charge_10_70_min" else None}
        facts[(variant_id, field)] = merge_fact(facts.get((variant_id, field)), candidate)
    for row in facts.values():
        row.setdefault("captured_at", row.get("retrieved_at"))
        row.setdefault("variant_applicability", [row["variant_id"]])
        row.setdefault("measurement_standard", None)
        if row.get("verification_status") == "CONFLICTED":
            row.setdefault("candidates", []).append({k: v for k, v in row.items() if k != "candidates"})
            row["verification_status"], row["value"] = "CONFLICT", None
        if row.get("verification_status") == "ANNOUNCED_SPECIFICATION" and row.get("value") is not None:
            row["announced_candidate"] = {"value": row["value"], "source_id": row["source_id"], "source_locator": row["source_locator"]}
            row["value"] = None
    # The VF2 PDF labels this accessory DC 3 kW, not maximum vehicle AC.
    vf2_ac = facts.get(("vf2_base", "ac_max_kw"))
    if vf2_ac and vf2_ac.get("value") == 3:
        vf2_ac["rejected_candidate"] = {"value": 3, "unit": "kW", "reason": "DC_ACCESSORY_MISCLASSIFIED_AS_MAX_AC",
                                      "source_id": vf2_ac["source_id"], "source_locator": vf2_ac["source_locator"]}
        vf2_ac.update(value=None, verification_status="MISSING_SOURCE")
    warranties_doc = read("normalized/warranties.json")
    for policy in warranties_doc["warranties"]:
        policy.setdefault("captured_at", policy.get("retrieved_at"))
        policy.setdefault("effective_from", None)
        policy.setdefault("variant_applicability", [])
        policy.setdefault("source_context", "Policy captured on " + str(policy.get("retrieved_at")) + "; not universal historical terms")
        if "vf2" in policy["vehicle_ids"] and policy.get("battery_warranty", {}).get("years") is not None:
            policy["battery_warranty_candidates"] = [{"value": policy["battery_warranty"], "source_id": policy["source_id"], "source_locator": policy["source_locator"], "verification_status": "UNVERIFIED"}]
            policy["battery_warranty"] = {"years": None, "km": None}
            policy["verification_by_field"] = {"vehicle_warranty": policy["verification_status"], "battery_warranty": "UNVERIFIED"}
    specs_doc = read("processed/specifications.json")
    from scripts.data_pipeline.reconcile_official_2026 import SPEC_PATHS
    for spec in specs_doc["specifications"]:
        for (variant_id, field), fact in facts.items():
            if spec["variant_id"] == variant_id and field in SPEC_PATHS:
                section, key = SPEC_PATHS[field]
                spec.setdefault(section, {})[key] = fact.get("value")
    # Canonical image rows have a single role. Keep other roles as metadata.
    assets_doc = read("normalized/assets.json")
    hashes, unique = set(), []
    root = Path(__file__).resolve().parents[2]
    for asset in assets_doc["assets"]:
        path = root / "frontend/public" / asset["url"].lstrip("/")
        digest = hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else asset["metadata_json"].get("original_sha256")
        key = (asset["vehicle_id"], digest or asset["url"])
        if key in hashes:
            match = next(a for a in unique if a["vehicle_id"] == asset["vehicle_id"] and a["metadata_json"].get("content_sha256") == digest)
            match["metadata_json"].setdefault("additional_roles", []).append(asset["asset_type"])
            continue
        hashes.add(key)
        asset["metadata_json"]["content_sha256"] = digest
        unique.append(asset)
    assets_doc["assets"] = unique
    # Largest vehicle shot wins, so tiny strips never become the catalog hero.
    # Deterministic: area desc, then existing primary, then sort order.
    ensure_single_primary(assets_doc["assets"])
    facts_doc["facts"] = list(facts.values())
    sources_doc["sources"] = list(sources.values())
    write("normalized/facts.json", facts_doc)
    write("normalized/sources.json", sources_doc)
    write("processed/sources.json", sources_doc)
    write("processed/specifications.json", specs_doc)
    write("normalized/assets.json", assets_doc)
    write("normalized/warranties.json", warranties_doc)
    write("processed/warranties.json", warranties_doc)
    print(json.dumps({"nerio_direct_fields": list(fields), "unique_asset_rows": len(unique)}))


if __name__ == "__main__":
    normalize()
