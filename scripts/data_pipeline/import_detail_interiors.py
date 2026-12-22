"""Import reviewed model-level interior photographs from VinFast product pages.

Images are sourced from exact PDP <img> URLs; no trim-specific applicability is
inferred. Existing media, including the earlier crawl, is never replaced.
"""

import hashlib
import io
import json
import re
import requests
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PAGES = {
    "vf3": "https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf3",
    "vf5": "https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf5",
    "vf6": "https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf6",
    "vf7": "https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf7",
    "vf8": "https://vinfastauto.com/vn_vi/dat-coc-xe-vf8",
    "vf9": "https://vinfastauto.com/vn_vi/dat-coc-xe-vf9",
    "vf8_all_new": "https://vinfastauto.com/vn_vi/dat-coc-xe-vf8-the-all-new-2026",
    "minio_green": "https://vinfastauto.com/vn_vi/minio-green",
    "vf2": "https://stg-cms-v2.vinfastauto.com/vn_vi/car-pdp-v2/vf2",
    "vf_mpv7": "https://stg-cms-v2.vinfastauto.com/vn_vi/car-pdp-v2/vf-mpv7",
    "limo_green": "https://stg-cms-v2.vinfastauto.com/vn_vi/car-pdp-v2/limo-green",
    "herio_green": "https://stg-cms-v2.vinfastauto.com/vn_vi/car-pdp-v2/herio-green",
    "vfe34": "https://vinfastauto.com/vn_vi/tong-quan-o-to-dien-vinfast-vf-e34",
    "vf_wild": "https://vinfastauto.com/vn_vi/dat-coc-xe-vf-wild",
}
STAGING = {"vf2", "vf_mpv7", "limo_green", "herio_green"}
CURATED_ARTICLE_INTERIORS = {
    "vf8": {
        "page_url": "https://vinfastauto.com/vn_vi/hinh-anh-noi-that-vf-8",
        "images": [
            ("https://static-cms-prod.vinfastauto.com/hinh-anh-thiet-ke-vf-8.jpg", "VF 8 — khoang lái nhìn từ hàng ghế sau"),
            ("https://static-cms-prod.vinfastauto.com/hinh-anh-noi-that-VF-8-khoang-hanh-khach.jpeg", "VF 8 — hàng ghế hành khách"),
            ("https://static-cms-prod.vinfastauto.com/vo-lang-D-cut-Vin%20VF8.jpeg", "VF 8 — vô lăng và màn hình trung tâm"),
            ("https://static-cms-prod.vinfastauto.com/noi-that-vf-8.png", "VF 8 — ghế trước và bảng điều khiển"),
        ],
    },
    "lac_hong_900lx": {
        "page_url": "https://vinfastauto.com/vn_vi/vinfast-ban-giao-lo-xe-lac-hong-dua-don-nguyen-thu-quoc-te-tai-dai-le-ky-niem-80-nam-quoc-khanh",
        "images": [
            ("https://static-cms-prod.vinfastauto.com/img_8793.jpeg", "Lạc Hồng 900 LX — chi tiết ốp gỗ khoang nội thất"),
            ("https://static-cms-prod.vinfastauto.com/img_8796.jpeg", "Lạc Hồng 900 LX — khoang lái"),
            ("https://static-cms-prod.vinfastauto.com/lac-hong-900-lx-9.jpeg", "Lạc Hồng 900 LX — chi tiết ghế"),
        ],
    },
}


class InteriorParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.images = []

    def handle_starttag(self, tag, attrs):
        if tag != "img":
            return
        data = dict(attrs)
        alt = data.get("alt", "")
        url = data.get("src", "")
        lowered = alt.lower()
        if not any(word in lowered for word in ("nội thất", "khoang lái", "khoang cabin", "ghế ngồi", "hàng ghế", "buồng lái")):
            return
        if not url.startswith("https://static-cms-prod.vinfastauto.com/"):
            return
        path = url.split("?", 1)[0].lower()
        if any(token in path for token in ("logo", "ngoai-that", "icon-dot")):
            return
        if url not in {item["url"] for item in self.images}:
            self.images.append({"alt": alt, "url": url})


def fetch(url):
    last_error = None
    for _ in range(3):
        try:
            response = requests.get(url, timeout=25)
            response.raise_for_status()
            return response.content
        except requests.RequestException as error:
            last_error = error
    raise last_error


def main():
    normalized = ROOT / "data/normalized"
    assets_doc = json.loads((normalized / "assets.json").read_text(encoding="utf-8"))
    sources_doc = json.loads((normalized / "sources.json").read_text(encoding="utf-8"))
    assets = assets_doc["assets"]
    known_urls = {asset.get("metadata_json", {}).get("source_url") for asset in assets}
    known_hashes = {asset.get("metadata_json", {}).get("content_sha256") for asset in assets}
    known_sources = {source["source_id"] for source in sources_doc["sources"]}
    now = datetime.now(timezone.utc).isoformat()
    added = 0
    for vehicle_id, page_url in PAGES.items():
        capture = f"raw/vinfast/detail_20261007/interior/{vehicle_id}.html"
        raw_path = ROOT / "data" / capture
        raw_path.parent.mkdir(parents=True, exist_ok=True)
        if raw_path.exists():
            html = raw_path.read_bytes()
        else:
            html = fetch(page_url)
            raw_path.write_bytes(html)
        parser = InteriorParser()
        parser.feed(html.decode("utf-8"))
        source_id = f"src_detail_interior_{vehicle_id}_20261007"
        if source_id not in known_sources:
            sources_doc["sources"].append({"source_id": source_id, "title": f"VinFast {vehicle_id} interior product photographs", "url": page_url, "raw_capture": capture, "source_type": "official_staging_product_page" if vehicle_id in STAGING else "official_product_page", "market": "VN", "language": "vi", "captured_at": now, "status": "ARCHIVED_EVIDENCE"})
        for index, candidate in enumerate(parser.images[:6]):
            url = candidate["url"]
            if vehicle_id == "vf7" and url.endswith("/hinh-anh-vinfast-vf7-interior-detail-3-desktop.webp"):
                continue  # Product page labels this logo-only frame as interior.
            if url in known_urls:
                continue
            content = fetch(url)
            with Image.open(io.BytesIO(content)) as image:
                image.verify()
            with Image.open(io.BytesIO(content)) as image:
                width, height = image.size
            if width < 600 or height < 350:
                continue
            digest = hashlib.sha256(content).hexdigest()
            if digest in known_hashes:
                continue
            extension = ".webp" if url.split("?", 1)[0].lower().endswith(".webp") else ".jpg"
            target = ROOT / "frontend/public/vehicles/crawl" / vehicle_id / f"interior-20261007-{index + 1}{extension}"
            target.parent.mkdir(parents=True, exist_ok=True)
            if target.exists() and target.read_bytes() != content:
                raise ValueError(f"Refusing to overwrite image: {target}")
            target.write_bytes(content)
            assets.append({"id": f"{vehicle_id}-int-{digest[:12]}", "vehicle_id": vehicle_id, "asset_type": "VEHICLE_INTERIOR", "url": f"/vehicles/crawl/{vehicle_id}/{target.name}", "format": extension[1:], "color_code": None, "is_primary": False, "sort_order": 70 + index, "metadata_json": {"vehicle_id": vehicle_id, "source_id": source_id, "source_url": url, "source_page_url": page_url, "source_capture": capture, "alt_text": candidate["alt"], "width": width, "height": height, "bytes": len(content), "content_sha256": digest, "provenance": "official_product_page_image", "applicability": "model_level", "license_status": "review_required"}})
            known_urls.add(url)
            known_hashes.add(digest)
            added += 1
        print(f"{vehicle_id}: {len(parser.images)} source candidates")
    for vehicle_id, article in CURATED_ARTICLE_INTERIORS.items():
        page_url = article["page_url"]
        capture = f"raw/vinfast/detail_20261007/interior/{'article_' if vehicle_id != 'lac_hong_900lx' else ''}{vehicle_id}.html"
        raw_path = ROOT / "data" / capture
        raw_path.parent.mkdir(parents=True, exist_ok=True)
        if not raw_path.exists():
            raw_path.write_bytes(fetch(page_url))
        html = raw_path.read_text(encoding="utf-8")
        source_id = f"src_detail_interior_{vehicle_id}_20261007" if vehicle_id == "lac_hong_900lx" else f"src_detail_interior_article_{vehicle_id}_20261007"
        if source_id not in known_sources:
            sources_doc["sources"].append({"source_id": source_id, "title": f"VinFast {vehicle_id} article interior photographs", "url": page_url, "raw_capture": capture, "source_type": "official_article", "market": "VN", "language": "vi", "captured_at": now, "status": "ARCHIVED_EVIDENCE"})
            known_sources.add(source_id)
        for index, (url, alt) in enumerate(article["images"]):
            filename = url.rsplit("/", 1)[-1]
            if filename not in html and filename.replace("%20", " ") not in html:
                raise ValueError(f"Curated image missing from article capture: {url}")
            if url in known_urls:
                continue
            content = fetch(url)
            with Image.open(io.BytesIO(content)) as image:
                image.verify()
            with Image.open(io.BytesIO(content)) as image:
                width, height = image.size
            if width < 600 or height < 350:
                raise ValueError(f"Curated interior image too small: {url}")
            digest = hashlib.sha256(content).hexdigest()
            if digest in known_hashes:
                continue
            extension = ".png" if url.lower().endswith(".png") else ".jpg"
            target = ROOT / "frontend/public/vehicles/crawl" / vehicle_id / f"interior-article-20261007-{index + 1}{extension}"
            target.parent.mkdir(parents=True, exist_ok=True)
            if target.exists() and target.read_bytes() != content:
                raise ValueError(f"Refusing to overwrite image: {target}")
            target.write_bytes(content)
            assets.append({"id": f"{vehicle_id}-int-{digest[:12]}", "vehicle_id": vehicle_id, "asset_type": "VEHICLE_INTERIOR", "url": f"/vehicles/crawl/{vehicle_id}/{target.name}", "format": extension[1:], "color_code": None, "is_primary": False, "sort_order": 70 + index, "metadata_json": {"vehicle_id": vehicle_id, "source_id": source_id, "source_url": url, "source_page_url": page_url, "source_capture": capture, "alt_text": alt, "width": width, "height": height, "bytes": len(content), "content_sha256": digest, "provenance": "official_article_reviewed", "applicability": "model_level", "license_status": "review_required"}})
            known_urls.add(url)
            known_hashes.add(digest)
            added += 1
    for path, document in ((normalized / "assets.json", assets_doc), (normalized / "sources.json", sources_doc)):
        path.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {added} interior images")


if __name__ == "__main__":
    main()
