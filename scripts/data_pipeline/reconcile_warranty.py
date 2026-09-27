"""Reconcile warranty policy with the reviewed raw excerpt.

The excerpt specifies personal-use groups only. Commercial eligibility and
charging/registration policy remain unknown until their own source is archived.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "data"
RAW = ROOT / "raw/vinfast/general/warranty_2026-09-26.json"
CHARGING = ROOT / "raw/vinfast/general/charging_policy_2026-09-19.json"


def build() -> dict:
    capture = json.loads(RAW.read_text(encoding="utf-8"))
    sections = {row["locator"]: row["summary"] for row in capture["sections"]}
    car = sections["Thời hạn bảo hành Ô tô > xe sử dụng tiêu chuẩn"]
    battery = sections["Phụ tùng xe mới bảo hành giới hạn > Pin cao áp"]
    # Fail closed if the reviewed excerpt changes. Values below are a careful
    # transcription of these two exact policy groups, not inferred per model.
    for text in ("VF 8 và VF 9: 10 năm hoặc 200.000 km", "VF 3, VF 5, VF 6, VF 7 và VF 8 The All New: 7 năm hoặc 160.000 km"):
        if text not in car:
            raise ValueError(f"Warranty car group missing from raw excerpt: {text}")
    for text in ("VF 8 và VF 9 được bảo hành 10 năm hoặc 200.000 km", "VF 3, VF 5, VF 6, VF 7 và VF 8 The All New được bảo hành 8 năm hoặc 160.000 km"):
        if text not in battery:
            raise ValueError(f"Warranty battery group missing from raw excerpt: {text}")

    def row(ids: list[str], vehicle_years: int, battery_years: int, km: int) -> dict:
        return {
            "vehicle_ids": ids,
            "vehicle_warranty": {"years": vehicle_years, "km": km},
            "battery_warranty": {"years": battery_years, "km": km},
            "usage_type": "personal",
            "source_id": capture["source_id"],
            "source_locator": [
                "Thời hạn bảo hành Ô tô > xe sử dụng tiêu chuẩn",
                "Phụ tùng xe mới bảo hành giới hạn > Pin cao áp",
            ],
            "verification_status": "VERIFIED",
        }

    charging = json.loads(CHARGING.read_text(encoding="utf-8")) if CHARGING.exists() else None
    charging_policy = {
        "source_id": "src_vinfast_charging", "verification_status": "MISSING",
        "verification_note": "No archived charging-policy source in data/raw.",
    }
    if charging:
        main_section = charging["sections"][0]
        yellow_section = charging["sections"][1]
        charging_policy = {
            **main_section["policy"],
            "source_id": charging["source_id"],
            "source_locator": [main_section["locator"], yellow_section["locator"]],
            "yellow_plate_restrictions_apply": yellow_section["policy"]["restricted_to_time_windows"],
            "verification_status": "VERIFIED",
        }

    return {
        "schema_version": "2.1",
        "source_ids": [capture["source_id"]] + ([charging["source_id"]] if charging else []),
        "notes": [
            "Derived from the reviewed warranty excerpt; recheck the live policy before commercial use.",
            "Commercial warranty varies by vehicle and history; no model-specific term is established by the excerpt.",
        ],
        "warranties": [
            row(["vf3", "vf5", "vf6", "vf7", "vf8_all_new"], 7, 8, 160000),
            row(["vf8", "vf9"], 10, 10, 200000),
        ],
        "charging_policy": charging_policy,
        "registration_incentive": {
            "source_id": "src_vinfast_charging",
            "verification_status": "MISSING",
            "verification_note": "No archived registration-policy source in data/raw.",
        },
    }


def main() -> None:
    result = build()
    for layer in ("normalized", "processed"):
        (ROOT / layer / "warranties.json").write_text(
            json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )


if __name__ == "__main__":
    main()
