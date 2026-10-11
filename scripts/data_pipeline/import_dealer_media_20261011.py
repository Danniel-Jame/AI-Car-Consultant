"""Register dealer-page photos archived 2026-10-11 after visual review.

Sources are public VinFast dealer pages (Long Biên, vinfastvietnam.com.vn,
Gia Lâm). Redistribution rights are unverified, so every asset is marked
`license_status: review_required`. Two Long Biên "Nerio" photos are actually
Limo Green (plate reads LIMO GREEN) and are filed under Limo Green.
Re-running is idempotent.
"""

import hashlib
import json
import shutil
from datetime import UTC, datetime
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data/raw/vinfast/dealer_20261011"
ASSETS = ROOT / "data/normalized/assets.json"
SOURCES = ROOT / "data/normalized/sources.json"
SOURCE_IDS = {
    "vinfastlongbien.com": ("src_dealer_longbien_20261011", "https://vinfastlongbien.com/vinfast-nerio-green/"),
    "vinfastvietnam.com.vn": ("src_dealer_vinfastvietnam_20261011", "https://vinfastvietnam.com.vn/vinfast-ec-van/"),
    "vinfastgialam.com": ("src_dealer_gialam_20261011", "https://vinfastgialam.com/vinfast-lac-hong-800s/"),
}
# Visual review corrections: raw file -> (vehicle, paint, view)
REVIEWED = {
    "nerio_green__vinfastlongbien__vinfast-nerio-green-2.jpg": ("limo_green", "limo_green_solar_ruby", "scene"),
    "nerio_green__vinfastlongbien__vinfast-nerio-green-8.jpg": ("limo_green", "limo_green_desat_silver", "front_34"),
}
LABEL = {"front_34": "góc 3/4 trước", "front": "chính diện trước", "side": "góc ngang", "rear_34": "góc 3/4 sau",
         "detail": "góc trên cao", "scene": "bối cảnh", "dashboard": "khoang lái", "cockpit": "khoang lái",
         "seats_front": "ghế trước", "seats_rear": "hàng ghế sau", "cargo": "khoang hàng"}


def main():
    manifest = json.loads((RAW / "manifest.json").read_text(encoding="utf-8"))
    assets = json.loads(ASSETS.read_text(encoding="utf-8"))
    sources = json.loads(SOURCES.read_text(encoding="utf-8"))
    vehicles = {v["vehicle_id"]: v["model"] for v in json.loads((ROOT / "data/normalized/vehicles.json").read_text(encoding="utf-8"))["vehicles"]}
    known = {s["source_id"] for s in sources["sources"]}
    for host, (source_id, page) in SOURCE_IDS.items():
        if source_id not in known:
            sources["sources"].append({"source_id": source_id, "title": f"VinFast dealer page ({host})", "url": page,
                                       "raw_capture": "raw/vinfast/dealer_20261011/manifest.json",
                                       "source_type": "dealer_showroom", "market": "VN", "language": "vi",
                                       "captured_at": datetime.now(UTC).isoformat(), "status": "ARCHIVED_EVIDENCE"})
    existing = {a["id"] for a in assets["assets"]}
    added = 0
    for item in manifest:
        vehicle_id, color_id, view = REVIEWED.get(item["raw_file"], (item["vehicle_id"], item["color_id"], item["view"]))
        stem = Path(item["raw_file"]).stem.split("__")[-1].lower()
        suffix = Path(item["raw_file"]).suffix.lower()
        asset_id = f"{vehicle_id}-dealer-{stem}-{suffix.lstrip('.')}"  # same stem ships as .jpg and .png
        if asset_id in existing:
            continue
        host = item["url"].split("/")[2]
        source_id = SOURCE_IDS[host][0]
        url = f"/vehicles/crawl/{vehicle_id}/dealer-{stem}{suffix}"
        target = ROOT / "frontend/public" / url.lstrip("/")
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(RAW / item["raw_file"], target)
        content = target.read_bytes()
        with Image.open(target) as image:
            width, height = image.size
        assets["assets"].append({
            "id": asset_id, "vehicle_id": vehicle_id, "asset_type": item["asset_type"], "url": url,
            "format": suffix.lstrip("."), "color_code": color_id, "is_primary": False,
            "sort_order": 500,
            "metadata_json": {
                "vehicle_id": vehicle_id, "source_id": source_id, "source_url": item["url"],
                "source_capture": f"raw/vinfast/dealer_20261011/{item['raw_file']}",
                "alt_text": f"VinFast {vehicles.get(vehicle_id, vehicle_id)} — {LABEL[view]}",
                "width": width, "height": height, "bytes": len(content),
                "content_sha256": hashlib.sha256(content).hexdigest(),
                "provenance": "dealer_showroom_page_reviewed", "license_status": "review_required",
                "view": view, "paint_review": "2026-10-11-visual",
            },
        })
        added += 1
    ASSETS.write_text(json.dumps(assets, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    SOURCES.write_text(json.dumps(sources, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print({"added": added})


if __name__ == "__main__":
    main()
