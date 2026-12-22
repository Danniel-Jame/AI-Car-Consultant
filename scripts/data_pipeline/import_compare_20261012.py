"""Refresh specifications from the official comparison dataset captured 2026-10-12.

Targeted alternative to normalize_showroom, which also rewrites assets, colours and
prices. This touches only spec groups, scalar facts parsed from the same fields,
compare-mapped feature availability and the variant's source edition. Existing
values are never blanked when a new field cannot be parsed as a scalar.

Input: data/raw/vinfast/specs_20261012/products.json, extracted from the
window.data.products object on https://shop.vinfastauto.com/vn_vi/so-sanh-xe-vinfast.
The 2026-10-12 capture adds VF 2, VF 8 The All New, VF MPV 7 and VF Wild editions.
"""
import json
import re

from scripts.data_pipeline.normalize_showroom import EDITIONS, LABELS, clean, numeric, with_unit
from scripts.data_pipeline.normalize_showroom import DATA, read, write

SOURCE = "src_vinfast_compare_dataset_20261012"
CAPTURE = "raw/vinfast/specs_20261012/products.json"
STAMP = "2026-10-12T00:00:00Z"
NEW_EDITIONS = {"TH14V": "vf2_base", "HC11V": "vf8_all_new_base", "SL1WV": "vf_mpv7_base", "HJ01V": "vf_wild_base"}
EDITION_MAP = {**EDITIONS, **NEW_EDITIONS}
FEATURE_FIELDS = {
    "rear_camera": ("safety", "reverseCamera"), "camera_360": ("safety", "360Camera"),
    "blind_spot_warning": ("adas", "blindSpotWarning"), "rear_cross_traffic_warning": ("adas", "rearCrossTrafficWarning"),
    "traffic_sign_recognition": ("adas", "recognizingSignals"), "wireless_charging": ("interior", "wirelessCharger"),
    "navigation": ("interior", "gps"), "rear_parking_assist": ("safety", "rearParkingSensor"),
}


def kerb_weight(value):
    """'1.870/450' (kerb / payload, kg) -> 1870; anything else is not a scalar."""
    match = re.fullmatch(r"\s*(\d{1,3}(?:\.\d{3})*|\d+)\s*/\s*\d[\d.]*\s*", str(value or ""))
    return float(match[1].replace(".", "")) if match else None


def main():
    products = json.loads((DATA / CAPTURE).read_text(encoding="utf-8"))["products"]
    sources_doc = read("normalized/sources.json")
    if not any(s["source_id"] == SOURCE for s in sources_doc["sources"]):
        sources_doc["sources"].append({
            "source_id": SOURCE, "title": "VinFast comparison dataset (2026-10-12 capture)",
            "url": "https://shop.vinfastauto.com/vn_vi/so-sanh-xe-vinfast#window.data.products",
            "raw_capture": CAPTURE, "source_type": "official_dataset", "market": "VN", "language": "vi",
            "captured_at": STAMP, "status": "ARCHIVED_EVIDENCE"})
    variants_doc = read("normalized/variants.json")
    variants = {v["variant_id"]: v for v in variants_doc["variants"]}
    facts_doc = read("normalized/facts.json")
    facts = {(f["variant_id"], f["field"]): f for f in facts_doc["facts"]}
    features_doc = read("normalized/features.json")
    groups_doc = read("normalized/spec_groups.json")
    groups = groups_doc["groups"]
    changes, skipped = [], []

    for product_key, product in products.items():
        if not isinstance(product, dict):
            continue
        for edition in product.get("listEdition", []):
            vid = EDITION_MAP.get(edition)
            if not vid:
                continue
            if vid not in variants:
                raise ValueError(f"Missing canonical variant {vid} for edition {edition}")
            raw = product[edition]["specs"]
            locator = {"capture": CAPTURE, "json_path": f"products.{product_key}.{edition}"}
            variant = variants[vid]
            variant["source_edition"] = edition
            variant["source_ids"] = list(dict.fromkeys(variant.get("source_ids", []) + [SOURCE]))

            groups[vid] = [{"id": category, "label": label, "rows": [
                {"id": key, "label": title, "value": clean(raw.get(category, {}).get(key)), "source_id": SOURCE,
                 "source_locator": {**locator, "field": f"specs.{category}.{key}"}}
                for key, title in labels.items() if key in raw.get(category, {})]} for category, (label, labels) in LABELS.items()]

            power = raw.get("powertrain", {})
            app = json.loads(raw.get("appView") or "{}")
            distance = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*\((NEDC|WLTP)\)\s*", str(power.get("distance")))
            values = {
                "max_power_kw": (with_unit(app.get("maxPower"), "kW") or with_unit(power.get("maxPower"), "kW"), "kW", "specs.appView.maxPower"),
                "max_torque_nm": (numeric(power.get("maxTorque")), "Nm", "specs.powertrain.maxTorque"),
                "battery_capacity_kwh": (numeric(power.get("batteryCapacity")), "kWh", "specs.powertrain.batteryCapacity"),
                "ac_max_kw": (with_unit(power.get("maxACCharging"), "kW"), "kW", "specs.powertrain.maxACCharging"),
                "dc_max_kw": (with_unit(power.get("maxDCCharging"), "kW"), "kW", "specs.powertrain.maxDCCharging"),
                "range_km": (numeric(distance[1]) if distance else None, "km", "specs.powertrain.distance"),
                "curb_weight_kg": (kerb_weight(raw.get("dimension", {}).get("kurbWeightPayload")), "kg", "specs.dimension.kurbWeightPayload"),
            }
            for field, (value, unit, path) in values.items():
                old = facts.get((vid, field))
                if value is None:
                    skipped.append({"variant_id": vid, "field": field, "raw": path})
                    continue
                # Values from other sources (brochures, FAQs) are more specific: only fill gaps or
                # refresh values that came from an earlier capture of this same compare dataset.
                if old and old.get("value") not in (None, "") and not str(old.get("source_id", "")).startswith("src_vinfast_compare_dataset"):
                    continue
                if old and old.get("value") == value and old.get("verification_status") == "VERIFIED":
                    continue
                # 41.1 -> 41 is the page rounding, not a new figure: keep the more precise value.
                if old and isinstance(old.get("value"), (int, float)) and field == "battery_capacity_kwh" and abs(old["value"] - value) < 0.5:
                    continue
                changes.append({"variant_id": vid, "field": field, "previous": (old or {}).get("value"), "value": value})
                facts[(vid, field)] = {**(old or {}), "fact_id": (old or {}).get("fact_id", f"{vid}_{field}"),
                                      "vehicle_id": variant["vehicle_id"], "variant_id": vid, "field": field, "value": value,
                                      "unit": unit, "source_id": SOURCE, "source_locator": {**locator, "source_field": path},
                                      "retrieved_at": STAMP, "effective_from": STAMP, "verification_status": "VERIFIED",
                                      "origin": "CRAWLED_OFFICIAL",
                                      "measurement_standard": distance[2] if field == "range_km" and distance else None}

            for feature in features_doc["features"]:
                if feature["feature_id"] not in FEATURE_FIELDS:
                    continue
                section, key = FEATURE_FIELDS[feature["feature_id"]]
                value = clean(raw.get(section, {}).get(key))
                if value not in {"Có", "Không"}:
                    continue
                feature["availability"][vid] = {"available": value == "Có", "verification_status": "VERIFIED", "source_id": SOURCE,
                                                "source_locator": {**locator, "field": f"specs.{section}.{key}"}}

    write("normalized/sources.json", sources_doc)
    write("normalized/variants.json", variants_doc)
    facts_doc["facts"] = list(facts.values())
    write("normalized/facts.json", facts_doc)
    write("normalized/features.json", features_doc)
    write("normalized/spec_groups.json", groups_doc)
    report = {"capture": CAPTURE, "changes": changes, "not_scalar": skipped}
    write("quality/compare_import_20261012.json", report)
    print(f"{len(changes)} fact changes, {len(skipped)} non-scalar fields kept as spec text; "
          f"spec groups for {sum(1 for p in products.values() if isinstance(p, dict) for e in p.get('listEdition', []) if e in EDITION_MAP)} editions")


if __name__ == "__main__":
    main()
