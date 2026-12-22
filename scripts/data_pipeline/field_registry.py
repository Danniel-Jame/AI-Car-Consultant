"""Canonical normalized identifiers shared by coverage and publication.

Names already consumed by Compare remain canonical; aliases are input-only.
Total and usable battery, charger rating and vehicle acceptance are distinct.
"""

FIELD_UNITS = {
    "list_price_vnd": "VND", "seat_count": "seats",
    "length_mm": "mm", "width_mm": "mm", "height_mm": "mm",
    "wheelbase_mm": "mm", "ground_clearance_mm": "mm",
    "curb_weight_kg": "kg", "payload_kg": "kg", "drivetrain": None,
    "max_power_kw": "kW", "max_torque_nm": "Nm",
    "battery_capacity_kwh": "kWh", "battery_usable_kwh": "kWh",
    "range_km": "km", "ac_max_kw": "kW", "dc_max_kw": "kW",
    "fast_charge_10_70_min": "min", "cargo_capacity_l": "L",
    "cargo_capacity_seats_folded_l": "L", "front_trunk_capacity_l": "L",
    "airbag_count": "airbags", "colors": None,
    "vehicle_warranty": None, "battery_warranty": None,
    "maintenance_schedule": None,
}
FIELD_ALIASES = {
    "battery_capacity_usable_kwh": "battery_usable_kwh",
    "ac_charge_power_kw": "ac_max_kw", "dc_charge_power_kw": "dc_max_kw",
    "trunk_capacity_l": "cargo_capacity_l", "list_vnd": "list_price_vnd",
}
STATES = ("VERIFIED", "NOT_NORMALIZED", "MISSING_SOURCE", "CONFLICT",
          "NOT_APPLICABLE", "SUPERSEDED", "UNVERIFIED")
PRIORITY_2 = {"vehicle_warranty", "battery_warranty", "maintenance_schedule"}
PRIORITY_3 = {"cargo_capacity_seats_folded_l", "front_trunk_capacity_l"}


def canonical_field(name):
    return FIELD_ALIASES.get(name, name)


def priority(name):
    return 2 if name in PRIORITY_2 else 3 if name in PRIORITY_3 else 1


def evidence_state(rows):
    """A populated zero/False is evidence; an unresolved candidate is not."""
    if any(r.get("verification_status") == "CONFLICT" for r in rows):
        return "CONFLICT"
    verified = [r for r in rows if r.get("verification_status") == "VERIFIED"
                and r.get("value") is not None and r.get("source_id")
                and any((r.get("source_locator") or {}).values())]
    values = {(str(r.get("value")), r.get("unit"), r.get("measurement_standard"))
              for r in verified}
    if len(values) > 1:
        return "CONFLICT"
    if verified:
        return "VERIFIED"
    if rows and all(r.get("verification_status") == "SUPERSEDED" for r in rows):
        return "SUPERSEDED"
    if any(r.get("verification_status") == "NOT_APPLICABLE" for r in rows):
        return "NOT_APPLICABLE"
    if any(r.get("value") is not None for r in rows):
        return "UNVERIFIED"
    return "MISSING_SOURCE"
