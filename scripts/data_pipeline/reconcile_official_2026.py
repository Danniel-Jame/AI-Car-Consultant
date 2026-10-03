"""Apply reviewed 2026 official source extracts to canonical and processed data."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "data"
RAW = ROOT / "raw/vinfast"
STAMP = "2026-09-27T00:00:00Z"
UNITS = {
    "length_mm": "mm", "width_mm": "mm", "height_mm": "mm", "wheelbase_mm": "mm",
    "ground_clearance_mm": "mm", "cargo_capacity_l": "L", "curb_weight_kg": "kg", "max_power_kw": "kW",
    "max_torque_nm": "Nm", "range_km": "km", "battery_capacity_kwh": "kWh",
    "ac_max_kw": "kW", "dc_max_kw": "kW", "fast_charge_10_70_min": "min",
}
SPEC_PATHS = {
    "length_mm": ("dimensions", "length_mm"), "width_mm": ("dimensions", "width_mm"),
    "height_mm": ("dimensions", "height_mm"), "wheelbase_mm": ("dimensions", "wheelbase_mm"),
    "ground_clearance_mm": ("dimensions", "ground_clearance_mm"),
    "cargo_capacity_l": ("dimensions", "cargo_capacity_l"),
    "curb_weight_kg": ("dimensions", "curb_weight_kg"),
    "max_power_kw": ("powertrain", "max_power_kw"), "max_torque_nm": ("powertrain", "max_torque_nm"),
    "range_km": ("range", "value_km"), "battery_capacity_kwh": ("battery", "capacity_kwh"),
    "ac_max_kw": ("charging", "ac_max_kw"), "dc_max_kw": ("charging", "dc_max_kw"),
    "fast_charge_10_70_min": ("charging", "fast_charge_10_70_min"),
}


def read(relative: str) -> dict:
    return json.loads((ROOT / relative).read_text(encoding="utf-8"))


def write(relative: str, document: dict) -> None:
    (ROOT / relative).write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    facts_doc = read("normalized/facts.json")
    prices_doc = read("normalized/prices.json")
    processed_prices_doc = read("processed/prices.json")
    specs_doc = read("processed/specifications.json")
    sources_doc = read("normalized/sources.json")
    features_doc = read("normalized/features.json")
    colors_doc = read("normalized/colors.json")
    processed_colors_doc = read("processed/colors.json")
    variants_doc = read("normalized/variants.json")
    vehicles_doc = read("normalized/vehicles.json")
    existing_facts = {(item["variant_id"], item["field"]): item for item in facts_doc["facts"]}
    prices = {item["variant_id"]: item for item in prices_doc["prices"]}
    processed_prices = {item["variant_id"]: item for item in processed_prices_doc["prices"]}
    specs = {item["variant_id"]: item for item in specs_doc["specifications"]}
    variants = {item["variant_id"]: item for item in variants_doc["variants"]}
    vehicles = {item["vehicle_id"]: item for item in vehicles_doc["vehicles"]}
    sources = {item["source_id"]: item for item in sources_doc["sources"]}
    features = {item["feature_id"]: item for item in features_doc["features"]}
    colors = {item["color_id"]: item for item in colors_doc["colors"]}
    processed_colors = {item["color_id"]: item for item in processed_colors_doc["colors"]}
    captures = []
    for path in sorted(RAW.rglob("*.json")):
        if path.name == "manifest.json":
            continue
        capture = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(capture, dict) and capture.get("source_id") and "sections" in capture and capture.get("capture_type") in {"reviewed_official_web_extraction", "reviewed_official_pdf_web_extraction"}:
            captures.append((path, capture))

    for path, capture in captures:
        source_id = capture["source_id"]
        sources[source_id] = {
            "source_id": source_id, "source_type": capture["capture_type"],
            "url": capture["url"], "title": source_id.replace("_", " "),
            "market": "VN", "language": "vi", "status": "CURRENT",
            "retrieved_at": STAMP,
            "raw_capture": str(path.relative_to(ROOT)).replace("\\", "/"),
        }
        for section in capture["sections"]:
            for variant_id, color_values in section.get("colors_by_variant", {}).items():
                variant = variants[variant_id]
                vehicle_id = variant["vehicle_id"]
                for color_id, display_name in color_values.items():
                    twin = next((c for c in colors.values()
                                 if c.get("vehicle_id") == vehicle_id and c.get("display_name") == display_name
                                 and c.get("color_id") != color_id
                                 and (set(c.get("available_variants", [])) == {variant_id}
                                      or variant_id in c.get("available_variants", []))), None)
                    if twin is not None:
                        # Same physical color already registered under another
                        # id scheme (e.g. archived page buttons): merge instead
                        # of publishing a duplicate swatch.
                        if variant_id not in twin.setdefault("available_variants", []):
                            twin["available_variants"].append(variant_id)
                        corroborating = twin.setdefault("corroborating_sources", [])
                        if source_id != twin.get("source_id") and source_id not in corroborating:
                            corroborating.append(source_id)
                        processed = processed_colors.setdefault(twin["color_id"], {"color_id": twin["color_id"]})
                        processed.update(twin)
                        processed["source_ids"] = list(dict.fromkeys(
                            processed.get("source_ids", []) + [source_id]
                        ))
                        continue
                    color = colors.setdefault(color_id, {"color_id": color_id})
                    available = color.setdefault("available_variants", [])
                    if variant_id not in available:
                        available.append(variant_id)
                    color.update({
                        "vehicle_id": vehicle_id, "display_name": display_name,
                        "type": "exterior", "approx_hex": None,
                        "approximate_color": True, "origin": "CRAWLED_OFFICIAL",
                        "source_id": source_id,
                        "source_locator": {"section": section["locator"]},
                        "verification_status": "VERIFIED",
                    })
                    color.pop("verification_note", None)
                    processed = processed_colors.setdefault(color_id, {"color_id": color_id})
                    processed.update(color)
                    processed["source_ids"] = list(dict.fromkeys(
                        processed.get("source_ids", []) + [source_id]
                    ))
                if source_id not in variant["source_ids"]:
                    variant["source_ids"].append(source_id)
                if source_id not in vehicles[vehicle_id]["source_ids"]:
                    vehicles[vehicle_id]["source_ids"].append(source_id)
            for variant_id, feature_values in section.get("features_by_variant", {}).items():
                for feature_id, available in feature_values.items():
                    if feature_id not in features:
                        raise ValueError(f"Unknown feature in capture: {feature_id}")
                    features[feature_id]["availability"][variant_id] = {
                        "available": available, "source_id": source_id,
                        "source_locator": {"section": section["locator"]},
                        "verification_status": "VERIFIED",
                    }
                variant = variants[variant_id]
                if source_id not in variant["source_ids"]:
                    variant["source_ids"].append(source_id)
            for variant_id, values in section.get("facts_by_variant", {}).items():
                variant = variants[variant_id]
                vehicle_id = variant["vehicle_id"]
                for field, value in values.items():
                    fact = existing_facts.get((variant_id, field))
                    if fact is None:
                        fact = {"fact_id": f"{variant_id}_{field}", "vehicle_id": vehicle_id,
                                "variant_id": variant_id, "field": field}
                        facts_doc["facts"].append(fact)
                        existing_facts[(variant_id, field)] = fact
                    fact.update({
                        "value": value, "unit": UNITS[field],
                        "measurement_standard": section.get("measurement_standard") if field == "range_km" else None,
                        "origin": "CRAWLED_OFFICIAL", "source_id": source_id,
                        "source_locator": {"page": None, "section": section["locator"]},
                        "retrieved_at": STAMP, "effective_from": None, "effective_to": None,
                        "verification_status": "VERIFIED",
                    })
                    fact.pop("verification_note", None)
                    group, key = SPEC_PATHS[field]
                    specs[variant_id][group][key] = value
                    if field == "range_km":
                        specs[variant_id]["range"].update({
                            "measurement_standard": section["measurement_standard"],
                            "source_id": source_id, "verification_status": "VERIFIED",
                        })
                if source_id not in variant["source_ids"]:
                    variant["source_ids"].append(source_id)
                if source_id not in vehicles[vehicle_id]["source_ids"]:
                    vehicles[vehicle_id]["source_ids"].append(source_id)
                if source_id not in specs[variant_id]["source_ids"]:
                    specs[variant_id]["source_ids"].append(source_id)

            for variant_id, item in section.get("prices_by_variant", {}).items():
                variant = variants[variant_id]
                vehicle_id = variant["vehicle_id"]
                locator = {"page": section["locator"], "row": variant_id,
                           "configuration": item["configuration"]}
                price = prices[variant_id]
                price.update({
                    "list_vnd": item["list_vnd"], "current_vnd": None,
                    "price_kind": "msrp_including_battery_vat",
                    "effective_from": capture["effective_from"], "effective_to": None,
                    "source_id": source_id, "source_locator": locator,
                    "verification_status": "VERIFIED",
                })
                price.pop("verification_note", None)
                processed_prices[variant_id].update({
                    "list_vnd": item["list_vnd"], "current_vnd": None,
                    "price_kind": "msrp_including_battery_vat",
                    "effective_date": capture["effective_from"], "source_id": source_id,
                    "source_locator": locator, "verification_status": "VERIFIED",
                })
                processed_prices[variant_id].pop("verification_note", None)
                specs[variant_id]["price"].update({
                    "list_vnd": item["list_vnd"], "current_vnd": None,
                    "price_kind": "msrp_including_battery_vat",
                    "effective_date": capture["effective_from"], "source_id": source_id,
                    "verification_status": "VERIFIED",
                })
                if source_id not in variant["source_ids"]:
                    variant["source_ids"].append(source_id)
                if source_id not in vehicles[vehicle_id]["source_ids"]:
                    vehicles[vehicle_id]["source_ids"].append(source_id)
                if source_id not in specs[variant_id]["source_ids"]:
                    specs[variant_id]["source_ids"].append(source_id)

    sources_doc["sources"] = list(sources.values())
    colors_doc["colors"] = list(colors.values())
    processed_colors_doc["colors"] = list(processed_colors.values())
    # The September 2026 price policy still lists VF 8 Eco/Plus for sale.
    vehicles["vf8"]["status"] = "CURRENT"
    for variant_id in ("vf8_eco", "vf8_plus"):
        variants[variant_id]["status"] = "CURRENT"
    # The September price document distinguishes VF 7 Plus Standard 2 (FWD)
    # from Standard 3 (AWD). These two canonical roof variants map to Standard
    # 2, so legacy AWD power must not be served alongside their FWD range/price.
    for variant_id, name in (
        ("vf7_plus", "VF 7 Plus trần thép (Tiêu chuẩn 2, FWD)"),
        ("vf7_plus_panoramic", "VF 7 Plus trần kính (Tiêu chuẩn 2, FWD)"),
    ):
        variants[variant_id]["name"] = name
        powertrain = specs[variant_id]["powertrain"]
        powertrain.update({
            "motor_count": 1, "motor_config": "single_front", "drivetrain": "FWD",
            "max_power_kw": None, "max_power_hp": None,
        })
    facts_doc["facts"] = [
        fact for fact in facts_doc["facts"]
        if not (fact["variant_id"] in {"vf7_plus", "vf7_plus_panoramic"}
                and fact["field"] == "max_power_kw")
    ]
    for relative, document in (
        ("normalized/facts.json", facts_doc), ("normalized/prices.json", prices_doc),
        ("processed/prices.json", processed_prices_doc),
        ("processed/specifications.json", specs_doc),
        ("normalized/sources.json", sources_doc),
        ("normalized/features.json", features_doc),
        ("normalized/colors.json", colors_doc),
        ("processed/colors.json", processed_colors_doc),
        ("normalized/variants.json", variants_doc),
        ("normalized/vehicles.json", vehicles_doc),
    ):
        write(relative, document)
    print(f"Reconciled {len(captures)} reviewed official captures")


if __name__ == "__main__":
    main()
