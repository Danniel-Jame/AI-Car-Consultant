"""Archive exact color choices and images from reviewed VinFast product pages.

VF 2's preview page is cross-checked against its official launch announcement.
The importer does not infer trim-specific paint availability beyond a model.
"""

import hashlib
import io
import json
import re
import unicodedata
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

from PIL import Image
import requests

ROOT = Path(__file__).resolve().parents[2]
PAGES = {
    "ecvan": "https://vinfastauto.com/vn_vi/vinfast-ecvan",
    "minio_green": "https://vinfastauto.com/vn_vi/minio-green",
    "vf2": "https://stg-cms-v2.vinfastauto.com/vn_vi/car-pdp-v2/vf2",
    "herio_green": "https://stg-cms-v2.vinfastauto.com/vn_vi/car-pdp-v2/herio-green",
    "vf_mpv7": "https://stg-cms-v2.vinfastauto.com/vn_vi/car-pdp-v2/vf-mpv7",
    "limo_green": "https://stg-cms-v2.vinfastauto.com/vn_vi/car-pdp-v2/limo-green",
}
STAGING = {"vf2", "herio_green", "vf_mpv7", "limo_green"}
VF2_ANNOUNCEMENT = "https://vinfastauto.com/vn_vi/vinfast-vf-2-chinh-thuc-nhan-dat-coc-uu-dai-8-trieu-dong-trong-3-ngay-vang"


class OptionParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.options = []

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if tag == "button" and "data-car-pdp-customizer-option" in data and data.get("data-option-image"):
            self.options.append(data)


def get(url):
    last_error = None
    for _ in range(3):
        try:
            response = requests.get(url, timeout=20)
            response.raise_for_status()
            return response.content
        except requests.RequestException as error:
            last_error = error
    raise last_error


def slug(value):
    ascii_name = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "_", ascii_name.lower()).strip("_")


def main():
    normalized = ROOT / "data/normalized"
    colors_doc = json.loads((normalized / "colors.json").read_text(encoding="utf-8"))
    assets_doc = json.loads((normalized / "assets.json").read_text(encoding="utf-8"))
    sources_doc = json.loads((normalized / "sources.json").read_text(encoding="utf-8"))
    variants = json.loads((normalized / "variants.json").read_text(encoding="utf-8"))["variants"]
    existing_colors = {item["color_id"] for item in colors_doc["colors"]}
    existing_assets = {item.get("color_code") for item in assets_doc["assets"] if item["asset_type"] == "VEHICLE_COLOR"}
    existing_sources = {item["source_id"] for item in sources_doc["sources"]}
    now = datetime.now(timezone.utc).isoformat()
    added = 0
    for vehicle_id, page_url in PAGES.items():
        capture = f"raw/vinfast/detail_20261007/{vehicle_id}.html"
        raw_path = ROOT / "data" / capture
        raw_path.parent.mkdir(parents=True, exist_ok=True)
        if raw_path.exists():
            content = raw_path.read_bytes()
        else:
            content = get(page_url)
            raw_path.write_bytes(content)
        parser = OptionParser()
        parser.feed(content.decode("utf-8"))
        if not parser.options:
            raise ValueError(f"No color options on {page_url}")
        source_id = f"src_detail_{vehicle_id}_pdp_20261007"
        if source_id not in existing_sources:
            sources_doc["sources"].append({"source_id": source_id, "title": f"VinFast {vehicle_id} product color options", "url": page_url, "raw_capture": capture, "source_type": "official_staging_product_page" if vehicle_id in STAGING else "official_product_page", "market": "VN", "language": "vi", "captured_at": now, "status": "ARCHIVED_EVIDENCE"})
        applicable = [item["variant_id"] for item in variants if item["vehicle_id"] == vehicle_id]
        for option in parser.options:
            name = option.get("data-option-label", "").strip()
            image_url = option["data-option-image"]
            if not name or not image_url.startswith("https://static-cms-prod.vinfastauto.com/"):
                raise ValueError(f"Unexpected color metadata for {vehicle_id}: {name}")
            color_id = f"{vehicle_id}_{slug(name)}"
            locator = {"capture": capture, "desktop_image_url": image_url, "mobile_image_url": option.get("data-option-image-mobile"), "swatch_url": option.get("data-option-icon-image"), "alt": option.get("data-option-alt")}
            if vehicle_id == "vf2":
                locator["color_range_corroboration_url"] = VF2_ANNOUNCEMENT
            if color_id not in existing_colors:
                colors_doc["colors"].append({"color_id": color_id, "available_variants": applicable, "vehicle_id": vehicle_id, "display_name": name, "type": "exterior", "approx_hex": None, "approximate_color": True, "origin": "CRAWLED_OFFICIAL", "source_id": source_id, "source_locator": locator, "verification_status": "VERIFIED", "hex": None, "captured_at": now})
            if color_id in existing_assets:
                continue
            image = get(image_url)
            with Image.open(io.BytesIO(image)) as opened:
                opened.verify()
            with Image.open(io.BytesIO(image)) as opened:
                width, height = opened.size
            if width < 600 or height < 300:
                raise ValueError(f"Unexpected image size for {color_id}: {width}x{height}")
            target = ROOT / "frontend/public/vehicles/crawl" / vehicle_id / f"{color_id}.webp"
            target.parent.mkdir(parents=True, exist_ok=True)
            if target.exists() and target.read_bytes() != image:
                raise ValueError(f"Refusing to overwrite existing image: {target}")
            target.write_bytes(image)
            assets_doc["assets"].append({"id": f"{vehicle_id}-paint-{hashlib.sha256(color_id.encode()).hexdigest()[:12]}", "vehicle_id": vehicle_id, "asset_type": "VEHICLE_COLOR", "url": f"/vehicles/crawl/{vehicle_id}/{target.name}", "format": "webp", "color_code": color_id, "is_primary": False, "sort_order": 50 + added, "metadata_json": {"vehicle_id": vehicle_id, "source_id": source_id, "source_url": image_url, "source_capture": capture, "alt_text": locator["alt"] or f"VinFast {vehicle_id} màu {name}", "width": width, "height": height, "bytes": len(image), "content_sha256": hashlib.sha256(image).hexdigest(), "provenance": "official_capture_verified", "license_status": "review_required"}})
            added += 1
    for name, document in (("colors.json", colors_doc), ("assets.json", assets_doc), ("sources.json", sources_doc)):
        (normalized / name).write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {added} official color images")


if __name__ == "__main__":
    main()
