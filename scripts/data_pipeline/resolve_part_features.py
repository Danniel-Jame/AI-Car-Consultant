"""Keep the physical-part index referentially complete without inventing equipment."""

import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "data"


def main() -> None:
    mapping = json.loads((DATA / "processed/part_feature_map.json").read_text(encoding="utf-8"))
    normalized_path = DATA / "normalized/features.json"
    processed_path = DATA / "processed/features.json"
    normalized = json.loads(normalized_path.read_text(encoding="utf-8"))
    processed = json.loads(processed_path.read_text(encoding="utf-8"))
    variants = [row["variant_id"] for row in json.loads(
        (DATA / "normalized/variants.json").read_text(encoding="utf-8"))["variants"]]
    existing = {row["feature_id"] for row in normalized["features"]}
    labels = {
        "electric_adjustment": "Gương chỉnh điện", "electric_fold": "Gương gập điện",
        "mirror_heating": "Sấy gương", "blind_spot_indicator": "Đèn báo điểm mù",
        "led_headlight": "Đèn pha LED", "drl": "Đèn chạy ban ngày",
        "electric_tailgate": "Cốp chỉnh điện", "ac_charging": "Sạc AC",
        "dc_fast_charging": "Sạc nhanh DC", "multifunction_buttons": "Nút đa chức năng",
        "steering_wheel_heating": "Sưởi vô lăng", "infotainment": "Hệ thống giải trí",
        "navigation": "Dẫn đường", "voice_assistant": "Trợ lý giọng nói",
        "electric_seat_adjustment": "Ghế chỉnh điện", "seat_heating": "Sưởi ghế",
        "seat_ventilation": "Thông gió ghế", "rear_seat_fold": "Gập ghế sau",
        "wireless_charging": "Sạc không dây", "usb_ports": "Cổng USB",
        "auto_climate": "Điều hòa tự động",
    }
    for feature_id in sorted({fid for row in mapping["mappings"] for fid in row["feature_ids"]} - existing):
        label = labels[feature_id]
        normalized["features"].append({
            "feature_id": feature_id, "display_name": label, "category": "unclassified",
            "availability": {vid: {"available": None, "verification_status": "MISSING"} for vid in variants},
            "benefits": [],
        })
        processed["features"].append({
            "feature_id": feature_id, "display_name": label, "category": "unclassified",
            "description": None, "availability": {}, "benefits": [], "trade_offs": [],
            "customer_need_tags": [], "fact_type": "MISSING", "source_ids": [],
            "verification_note": "Part index only; no variant availability claim.",
        })
    for path, document in ((normalized_path, normalized), (processed_path, processed)):
        path.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA / "quality/orphan_feature_references.json").write_text(
        json.dumps({"orphans": []}, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
