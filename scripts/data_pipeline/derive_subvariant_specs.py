"""Give configuration sub-variants the official spec rows of their base edition.

Owner decision 2026-10-12: sub-variants with no edition of their own on the official
compare page inherit the base edition's rows. Where the base row already lists the
sub-variant's option (VF 7 Plus prints "1 Motor: … · Tùy chọn: 2 Motor: …"), the
matching side is selected; nothing else is invented. Every inherited row records
`inherited_from`.
"""
import copy
import json
import re

from scripts.data_pipeline.normalize_showroom import read, write

# sub-variant -> (base variant, option to pick from "A · Tùy chọn: B" rows, explicit overrides)
SUBVARIANTS = {
    "vf7_plus_awd": ("vf7_plus", "option", {("powertrain", "drivetrain"): "AWD/2 cầu toàn thời gian"}),
    "vf7_plus_panoramic": ("vf7_plus", "base", {("powertrain", "drivetrain"): "FWD/Cầu trước",
                                                ("exterior", "sunroof"): "Có · Trần kính toàn cảnh"}),
}
SCALAR_FACTS = {("powertrain", "maxTorque"): ("max_torque_nm", "Nm"), ("powertrain", "distance"): ("range_km", "km")}


def pick(text, side):
    """'1 Motor: 310 · Tùy chọn: 2 Motor: 500' -> '310' (base) or '500' (option)."""
    parts = re.split(r"\s*·\s*Tùy chọn:\s*", text or "")
    if len(parts) != 2:
        return text
    chosen = parts[0] if side == "base" else parts[1]
    return re.sub(r"^\s*\d\s*Motor:\s*", "", chosen).strip()


def main():
    groups_doc = read("normalized/spec_groups.json")
    groups = groups_doc["groups"]
    facts_doc = read("normalized/facts.json")
    facts = {(f["variant_id"], f["field"]): f for f in facts_doc["facts"]}
    variants = {v["variant_id"]: v for v in read("normalized/variants.json")["variants"]}
    for vid, (base, side, overrides) in SUBVARIANTS.items():
        if vid not in variants or base not in groups:
            raise ValueError(f"{vid} or base {base} missing")
        inherited = copy.deepcopy(groups[base])
        for group in inherited:
            for row in group["rows"]:
                key = (group["id"], row["id"])
                row["value"] = overrides.get(key, pick(row["value"], side))
                row["inherited_from"] = base
                if key in SCALAR_FACTS and row["value"]:
                    field, unit = SCALAR_FACTS[key]
                    match = re.match(r"\s*(\d+(?:,\d+)?)", row["value"])
                    if match and not (facts.get((vid, field)) or {}).get("value"):
                        value = float(match[1].replace(",", "."))
                        facts[(vid, field)] = {
                            "fact_id": f"{vid}_{field}", "vehicle_id": variants[vid]["vehicle_id"], "variant_id": vid,
                            "field": field, "value": value, "unit": unit, "source_id": row["source_id"],
                            "source_locator": {**{k: v for k, v in (row.get("source_locator") or {}).items() if k != "field"}, "source_field": (row.get("source_locator") or {}).get("field"), "option": side},
                            "verification_status": "VERIFIED", "origin": "CRAWLED_OFFICIAL",
                            "measurement_standard": "NEDC" if field == "range_km" and "NEDC" in row["value"] else None,
                            "inherited_from": base}
        groups[vid] = inherited
        print(vid, "inherits", base, "option" if side == "option" else "base configuration")
    facts_doc["facts"] = list(facts.values())
    write("normalized/facts.json", facts_doc)
    write("normalized/spec_groups.json", groups_doc)


if __name__ == "__main__":
    main()
