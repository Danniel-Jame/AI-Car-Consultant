"""Capture source-attributed hero images for catalog models without showroom pages."""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
PUBLIC = ROOT / "frontend/public"
ITEMS = {
    "vfe34": {
        "source_id": "src_vinfast_vfe34_gallery_2022",
        "page": "https://vinfastauto.com/vn_vi/hinh-anh-vinfast-vf-e34-mau-trang-moi-nhat-va-gia-ban",
        "image": "https://static-cms-prod.vinfastauto.com/thiet-ke-vf-%20e34-mau-trang-tre-trung-nang-dong_1651317215.jpg",
        "alt": "VinFast VF e34 màu trắng trên phố",
    },
    "lac_hong_900lx": {
        "source_id": "src_vinfast_lachong_900lx_2025",
        "page": "https://vinfastauto.com/vn_vi/vinfast-ban-giao-lo-xe-lac-hong-dua-don-nguyen-thu-quoc-te-tai-dai-le-ky-niem-80-nam-quoc-khanh",
        "image": "https://static-cms-prod.vinfastauto.com/lac-hong-900-lx-6.jpeg",
        "alt": "VinFast Lạc Hồng 900 LX nhìn chính diện",
    },
    "lac_hong_800s": {
        "source_id": "src_vinfast_lachong_800s_2026",
        "page": "https://vinfastauto.com/vn_vi/vinfast-gioi-thieu-dong-xe-sieu-sang-lac-hong-800s",
        "image": "https://static-cms-prod.vinfastauto.com/lac-hong-800s.jpg",
        "alt": "VinFast Lạc Hồng 800S",
        "crop": (180, 300, 1590, 950),
    },
    "lac_hong_900s": {
        "source_id": "src_vinfast_lachong_900s_2026",
        "page": "https://vinfastauto.com/vn_vi/vinfast-gioi-thieu-dong-xe-sieu-sang-lac-hong-900s",
        "image": "https://static-cms-prod.vinfastauto.com/lac-hong-900s.jpg",
        "alt": "VinFast Lạc Hồng 900S",
        "crop": (180, 300, 1590, 950),
    },
    "vinbus": {
        "source_id": "src_vinfast_vinbus_gallery_2021",
        "page": "https://vinfastauto.com/vn_vi/kham-pha-vinbus-xe-buyt-dien-dau-tien-tai-viet-nam",
        "image": "https://static-cms-prod.vinfastauto.com/xe-buyt-dien-vinfast-1_1641283467.jpg",
        "alt": "Xe buýt điện VinFast VinBus màu xanh",
    },
}


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    stamp = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    session = requests.Session()
    session.headers.update({"User-Agent": "Mozilla/5.0 (compatible; VinFastCatalogResearch/1.0)"})
    records, failures = [], []
    assets_doc = json.loads((DATA / "normalized/assets.json").read_text(encoding="utf-8"))
    assets = assets_doc["assets"]
    vehicles = {v["vehicle_id"]: v for v in json.loads((DATA / "normalized/vehicles.json").read_text(encoding="utf-8"))["vehicles"]}
    for vehicle_id, meta in ITEMS.items():
        try:
            response = session.get(meta["image"], timeout=45)
            response.raise_for_status()
            raw = response.content
            with Image.open(BytesIO(raw)) as image:
                original_size = image.size
                source_format = image.format
                if meta.get("crop"):
                    image = image.crop(meta["crop"])
                image = image.convert("RGB")
                image.thumbnail((1920, 1280))
                public_rel = Path("vehicles/crawl") / vehicle_id / f"{vehicle_id}_official_hero.webp"
                public_path = PUBLIC / public_rel
                public_path.parent.mkdir(parents=True, exist_ok=True)
                image.save(public_path, "WEBP", quality=88, method=0)
                size = image.size
            raw_rel = Path("raw/vinfast/showrooms/official") / f"{vehicle_id}{Path(meta['image']).suffix.split('?')[0]}"
            raw_path = DATA / raw_rel
            raw_path.parent.mkdir(parents=True, exist_ok=True)
            raw_path.write_bytes(raw)
            source_capture = "raw/vinfast/showrooms/official_unlisted_media.json"
            for old in assets:
                if old["vehicle_id"] == vehicle_id and old.get("asset_type") == "CATALOG_PRIMARY":
                    old["is_primary"] = False
            assets = [a for a in assets if a["id"] != f"{vehicle_id}-official-primary"]
            public_bytes = public_path.read_bytes()
            assets.append({
                "id": f"{vehicle_id}-official-primary", "vehicle_id": vehicle_id,
                "asset_type": "CATALOG_PRIMARY", "url": "/" + public_rel.as_posix(),
                "format": "webp", "color_code": None, "is_primary": True, "sort_order": 0,
                "metadata_json": {
                    "vehicle_id": vehicle_id, "source_id": meta["source_id"],
                    "source_url": meta["image"], "source_capture": source_capture,
                    "source_page_url": meta["page"], "alt_text": meta["alt"],
                    "width": size[0], "height": size[1], "original_width": original_size[0],
                    "original_height": original_size[1], "bytes": len(public_bytes),
                    "original_sha256": hashlib.sha256(raw).hexdigest(),
                    "content_sha256": hashlib.sha256(public_bytes).hexdigest(),
                    "provenance": "official_vinfast_page_image", "license_status": "review_required",
                },
            })
            records.append({"vehicle_id": vehicle_id, **meta, "raw_capture": str(raw_rel).replace("\\", "/"), "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw), "source_format": source_format, "output": "/" + public_rel.as_posix(), "output_size": list(size)})
        except Exception as error:
            failures.append({"vehicle_id": vehicle_id, "source_url": meta["image"], "error": f"{type(error).__name__}: {error}"})
    assets_doc["assets"] = assets
    write(DATA / "normalized/assets.json", assets_doc)
    write(DATA / "raw/vinfast/showrooms/official_unlisted_media.json", {"retrieved_at": stamp, "captures": records, "failures": failures})
    source_doc = json.loads((DATA / "normalized/sources.json").read_text(encoding="utf-8"))
    source_rows = source_doc["sources"]
    known = {s["source_id"] for s in source_rows}
    for vehicle_id, meta in ITEMS.items():
        if meta["source_id"] not in known:
            source_rows.append({"source_id": meta["source_id"], "source_type": "official_vinfast_gallery_image", "url": meta["page"], "title": f"VinFast {vehicles[vehicle_id]['model']} image source", "market": "VN", "language": "vi", "status": "CRAWLED_REFERENCE", "retrieved_at": stamp, "raw_capture": "raw/vinfast/showrooms/official_unlisted_media.json", "captured_at": stamp[:10]})
    write(DATA / "normalized/sources.json", source_doc)
    write(DATA / "processed/sources.json", source_doc)
    write(DATA / "quality/official_unlisted_media_import.json", {"captures": records, "failures": failures, "note": "Image only; all image sources are attributed. Copyright/license status remains review_required."})
    print(f"Captured {len(records)} official source images; {len(failures)} failures")
    for failure in failures:
        print(failure)


if __name__ == "__main__":
    main()
