"""Publish reviewed dealer gallery heroes and report unpromoted spec evidence."""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
PUBLIC = ROOT / "frontend/public"

SPEC_LABELS = {
    "dài x rộng x cao": "dimensions_mm",
    "chiều dài cơ sở": "wheelbase_mm",
    "khoảng sáng gầm": "ground_clearance_mm",
    "công suất tối đa": "max_power_kw",
    "mômen xoắn cực đại": "max_torque_nm",
    "mô men xoắn cực đại": "max_torque_nm",
    "quãng đường di chuyển": "range_km",
    "dung lượng pin": "battery_capacity_kwh",
    "dung lượng pin khả dụng": "battery_capacity_kwh",
}
SPEC_GROUP_PATHS = {
    "dimensions_mm": ("dimension", "length"),
    "wheelbase_mm": ("dimension", "wheelbase"),
    "ground_clearance_mm": ("dimension", "croundClearance"),
    "max_power_kw": ("powertrain", "maxPower"),
    "max_torque_nm": ("powertrain", "maxTorque"),
    "range_km": ("powertrain", "distance"),
    "battery_capacity_kwh": ("powertrain", "batteryCapacity"),
}


def read(path):
    return json.loads((DATA / path).read_text(encoding="utf-8"))


def write(path, value):
    target = DATA / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def normalize():
    manifest = read("raw/vinfast/showrooms/manifest.json")
    vehicles = {v["vehicle_id"]: v for v in read("normalized/vehicles.json")["vehicles"]}
    variants = read("normalized/variants.json")["variants"]
    facts = read("normalized/facts.json")["facts"]
    sources = read("normalized/sources.json")["sources"]
    known_source_ids = {s["source_id"] for s in sources}
    assets_doc = read("normalized/assets.json")
    assets = assets_doc["assets"]
    by_capture = {c["capture_id"]: c for c in manifest["captures"]}
    additions, misses, evidence = [], [], []

    # A single reviewed first/gallery image per product page becomes the card
    # hero. The source page scopes it to that model; the contact sheet was
    # visually reviewed before this step. Existing asset rows remain preserved.
    for vehicle_id, vehicle in vehicles.items():
        capture = by_capture.get(f"{vehicle_id}_danang")
        if not capture or capture.get("status_code") != 200:
            misses.append({"vehicle_id": vehicle_id, "reason": "no public Danang showroom product page returned HTML"})
            continue
        image = next((i for i in capture.get("images", []) if i.get("path")), None)
        if not image:
            misses.append({"vehicle_id": vehicle_id, "reason": "product page returned no image meeting minimum dimensions"})
            continue
        source_id = capture["source_id"]
        if source_id not in known_source_ids:
            raise ValueError(f"Unregistered source {source_id}")
        rel_path = Path(image["path"])
        source_path = DATA / rel_path
        if hashlib.sha256(source_path.read_bytes()).hexdigest() != image["sha256"]:
            raise ValueError(f"Source image hash changed: {source_path}")
        target_rel = Path("vehicles/crawl") / vehicle_id / f"{vehicle_id}_showroom_hero.webp"
        target = PUBLIC / target_rel
        target.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(source_path) as original:
            original_width, original_height = original.size
            converted = original.convert("RGBA" if "A" in original.getbands() or "transparency" in original.info else "RGB")
            converted.thumbnail((1920, 1920))
            converted.save(target, "WEBP", quality=88, method=0)
            width, height = converted.size
        served = target.read_bytes()
        # Preserve unique asset ids and one catalog primary for each vehicle.
        for old in assets:
            if old["vehicle_id"] == vehicle_id and old.get("asset_type") == "CATALOG_PRIMARY":
                old["is_primary"] = False
        asset_id = f"{vehicle_id}-showroom-primary"
        assets = [a for a in assets if a["id"] != asset_id]
        assets.append({
            "id": asset_id, "vehicle_id": vehicle_id, "asset_type": "CATALOG_PRIMARY",
            "url": "/" + target_rel.as_posix(), "format": "webp", "color_code": None,
            "is_primary": True, "sort_order": 0,
            "metadata_json": {
                "vehicle_id": vehicle_id, "source_id": source_id, "source_url": image["url"],
                "source_capture": image["path"].rsplit("/", 2)[0] + "/page.html",
                "alt_text": image.get("alt") or f"{vehicle['manufacturer']} {vehicle['model']}",
                "width": width, "height": height, "original_width": original_width,
                "original_height": original_height, "bytes": len(served),
                "original_sha256": image["sha256"], "content_sha256": hashlib.sha256(served).hexdigest(),
                "provenance": "dealer_showroom_page_reviewed", "license_status": "review_required",
            },
        })
        additions.append({"vehicle_id": vehicle_id, "url": image["url"], "catalog_url": "/" + target_rel.as_posix(), "source_id": source_id, "size": [width, height]})

    # Dealer tables are captured verbatim. Extract only scalar-looking rows to
    # a review report; page-level tables often combine trims or disagree with
    # manufacturer sources, so no dealer number is silently made canonical.
    current_variants = {}
    for variant in variants:
        if variant.get("status") == "CURRENT":
            current_variants.setdefault(variant["vehicle_id"], []).append(variant["variant_id"])
    fact_index = {}
    for fact in facts:
        if fact.get("verification_status") == "VERIFIED":
            fact_index.setdefault((fact.get("vehicle_id"), fact["field"]), []).append(fact.get("value"))
    groups = read("normalized/spec_groups.json").get("groups", {})
    grouped_values = {}
    variant_vehicles = {v["variant_id"]: v["vehicle_id"] for v in variants}
    for variant_id, sections in groups.items():
        vehicle_id = variant_vehicles.get(variant_id)
        if not vehicle_id:
            continue
        by_section = {section.get("id"): section.get("rows", []) for section in sections}
        for field, (section_id, row_id) in SPEC_GROUP_PATHS.items():
            row = next((r for r in by_section.get(section_id, []) if r.get("id") == row_id and r.get("value") not in (None, "")), None)
            if row:
                grouped_values.setdefault((vehicle_id, field), []).append(row["value"])
    for capture in manifest["captures"]:
        if capture.get("status_code") != 200:
            continue
        vehicle_id = capture["vehicle_id"]
        for table_no, table in enumerate(capture.get("spec_tables", [])):
            for row_no, row in enumerate(table):
                if len(row) < 2 or not row[1].strip():
                    continue
                label = re.sub(r"\s+", " ", row[0]).strip().casefold()
                field = next((mapped for phrase, mapped in SPEC_LABELS.items() if phrase in label), None)
                if not field:
                    continue
                value = re.sub(r"\s+", " ", row[1]).strip()
                numeric_tokens = re.findall(r"\d+(?:[.,]\d+)?", value)
                old = fact_index.get((vehicle_id, field), [])
                scalar = float(numeric_tokens[0].replace(",", ".")) if len(numeric_tokens) == 1 else None
                old_numbers = [float(x) for x in old if isinstance(x, (int, float))]
                group_values = grouped_values.get((vehicle_id, field), [])
                group_numbers = [float(tokens[0].replace(",", ".")) for group_value in group_values
                                 if len(tokens := re.findall(r"\d+(?:[.,]\d+)?", str(group_value))) == 1]
                if scalar is None:
                    status = "COMPOUND_REVIEW"
                elif any(abs(scalar - existing) < 0.01 for existing in old_numbers + group_numbers):
                    status = "EXISTING_MATCH"
                elif old_numbers or group_values:
                    status = "CONFLICT_REVIEW"
                else:
                    status = "MISSING_FACT_CANDIDATE"
                evidence.append({
                    "vehicle_id": vehicle_id, "variant_ids": current_variants.get(vehicle_id, []),
                    "source_id": capture["source_id"], "source_url": capture["url"],
                    "capture": capture.get("raw_capture"), "table_index": table_no,
                    "row_index": row_no, "label": row[0], "field_candidate": field,
                    "raw_value": value, "numeric_tokens": numeric_tokens, "scalar_candidate": scalar,
                    "existing_verified_values": old, "existing_spec_group_values": group_values,
                    "review_status": status,
                    "promotion_note": "Dealer page evidence only; confirm exact trim and canonical official source before updating facts.",
                })
    assets_doc["assets"] = assets
    write("normalized/assets.json", assets_doc)
    write("quality/showroom_asset_import.json", {"assets_added": additions, "unavailable_models": misses, "visual_review": "Contact sheet reviewed; one product-page hero per model. Dealer photos retain source attribution and license status review_required."})
    write("quality/showroom_spec_evidence.json", {"scope": "Dealer product page spec tables captured but not promoted into canonical facts", "records": evidence})
    return additions, misses, evidence


if __name__ == "__main__":
    added, missing, evidence = normalize()
    print(f"Added {len(added)} showroom heroes; {len(missing)} models lack a page; {len(evidence)} spec evidence rows captured for review")

