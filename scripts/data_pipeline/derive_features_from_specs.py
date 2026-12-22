"""Derive feature yes/no from official spec-group text (owner decision 2026-10-12).

Only explicit wording is used: a rule returns True/False when the official row states
it, and None when it does not (the feature then stays unknown). Existing VERIFIED
states from another source are never overwritten. Each derived state records the
spec row it came from and the rule, so it can be audited or reverted.
"""
import json
import re

from scripts.data_pipeline.normalize_showroom import read, write


def has(*words):
    return lambda text: True if any(w.lower() in text.lower() for w in words) else False


def yes_no(text):
    return True if text.startswith("Có") else False if text.startswith("Không") else None


def airbags(predicate):
    def rule(text):
        match = re.match(r"\s*(\d+)\s*túi khí", text)
        return predicate(int(match[1])) if match else None
    return rule


def charging(text):
    return False if text.startswith("Không") else True if re.search(r"\d\s*kW", text) else None


# feature_id -> (spec group, row, rule). A rule receives the row text and returns True/False/None.
RULES = {
    "abs": ("safety", "abs", yes_no), "ebd": ("safety", "ebd", yes_no), "brake_assist": ("safety", "ba", yes_no),
    "esc": ("safety", "esc", yes_no), "traction_control": ("safety", "tcs", yes_no),
    "hill_start_assist": ("safety", "has", yes_no), "rollover_mitigation": ("safety", "rom", yes_no),
    "emergency_braking_assist": ("adas", "frontEmergencyAutoBraking", yes_no),
    "electric_adjustment": ("exterior", "electricallyFolding", has("Chỉnh điện")),
    "electric_fold": ("exterior", "electricallyFolding", has("Gập điện")),
    "mirror_heating": ("exterior", "electricallyFolding", has("Sấy")),
    "led_headlight": ("exterior", "auto", lambda t: True if "LED" in t else False if "Halogen" in t else None),
    "drl": ("exterior", "drl", lambda t: False if t.startswith("Không") else True),
    "panoramic_glass_roof": ("exterior", "sunroof", lambda t: None if "Tùy chọn" in t else yes_no(t)),
    "auto_climate": ("interior", "airConditioner", lambda t: True if t.startswith("Tự động") else False if re.search(r"chỉnh cơ|quạt gió", t, re.I) else None),
    "pm25_air_filter": ("interior", "airConditionerCabin", lambda t: True if "PM 2.5" in t else None),
    "electric_seat_adjustment": ("interior", "driverSeatAdjustment", lambda t: True if "Chỉnh điện" in t else False if "Chỉnh cơ" in t else None),
    "seat_heating": ("interior", "driverSeatAdjustment", lambda t: True if "sưởi" in t else False if re.search(r"Chỉnh (cơ|điện)", t) else None),
    "seat_ventilation": ("interior", "driverSeatAdjustment", lambda t: True if "thông gió" in t else False if re.search(r"Chỉnh (cơ|điện)", t) else None),
    "usb_ports": ("interior", "usb", lambda t: True if "Type" in t else False if t.startswith("Không") else None),
    "infotainment": ("interior", "informationCenter", lambda t: True if "inch" in t else False if t.startswith("Không") else None),
    "rear_8_in_display": ("interior", "informationCenter", lambda t: True if "8 inch phía sau" in t else False if "inch" in t or t.startswith("Không") else None),
    "multifunction_buttons": ("interior", "leatherWrapped", lambda t: True if "nút" in t.lower() else False if t.strip(" .") == "Loại thông thường" else None),
    "cruise_control": ("adas", "cruiseControl", lambda t: False if t.startswith("Không") else True),
    "adaptive_cruise_control": ("adas", "cruiseControl", lambda t: True if "thích ứng" in t else False),
    "7_airbags": ("safety", "airbagSystem", airbags(lambda n: True if n == 7 else False if n < 7 else None)),
    "driver_airbag": ("safety", "airbagSystem", airbags(lambda n: n >= 1)),
    "ac_charging": ("powertrain", "maxACCharging", charging),
    "dc_fast_charging": ("powertrain", "maxDCCharging", charging),
}


def main():
    features_doc = read("normalized/features.json")
    groups = read("normalized/spec_groups.json")["groups"]
    features = {f["feature_id"]: f for f in features_doc["features"]}
    added = kept = 0
    for vid, variant_groups in groups.items():
        rows = {(g["id"], r["id"]): r for g in variant_groups for r in g["rows"]}
        for feature_id, (group, row_id, rule) in RULES.items():
            row = rows.get((group, row_id))
            if feature_id not in features or not row or not row.get("value"):
                continue
            value = rule(row["value"])
            if value is None:
                continue
            current = features[feature_id]["availability"].get(vid)
            if current and current.get("verification_status") == "VERIFIED" and current.get("derived_from") is None:
                kept += 1
                continue
            features[feature_id]["availability"][vid] = {
                "available": bool(value), "verification_status": "VERIFIED", "source_id": row["source_id"],
                "source_locator": row.get("source_locator"),
                "derived_from": {"spec_row": f"{group}.{row_id}", "text": row["value"], "rule": "derive_features_from_specs"},
            }
            added += 1
    write("normalized/features.json", features_doc)
    print(f"derived {added} feature states from official spec rows; kept {kept} existing verified states")


if __name__ == "__main__":
    main()
