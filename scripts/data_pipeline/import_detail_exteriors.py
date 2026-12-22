"""Import manually reviewed exterior photographs from official VinFast PDPs.

The review manifest was selected from contact sheets on 2026-10-08. It excludes
people-dominant VF 5/VF 8 imagery; model-level photos are not paint proofs.
"""

import hashlib
import io
import json
import requests
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("detail_exterior_review_20261008.json")
ASSETS = ROOT / "data/normalized/assets.json"
SOURCES = ROOT / "data/normalized/sources.json"


def main():
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    asset_doc = json.loads(ASSETS.read_text(encoding="utf-8"))
    source_doc = json.loads(SOURCES.read_text(encoding="utf-8"))
    known_urls = {a.get("metadata_json", {}).get("source_url") for a in asset_doc["assets"]}
    known_sources = {s["source_id"] for s in source_doc["sources"]}
    now = datetime.now(timezone.utc).isoformat()
    added = 0
    for vehicle, group in manifest.items():
        if not group["images"]:
            continue
        page = group["page"]
        response = requests.get(page, timeout=40)
        response.raise_for_status()
        html = response.content
        capture = f"raw/vinfast/detail_20261008/exterior/{vehicle}.html"
        target_capture = ROOT / "data" / capture
        target_capture.parent.mkdir(parents=True, exist_ok=True)
        target_capture.write_bytes(html)
        html_text = html.decode("utf-8", errors="replace")
        source_id = f"src_detail_exterior_{vehicle}_20261008"
        if source_id not in known_sources:
            source_doc["sources"].append({"source_id": source_id,
                                          "title": f"VinFast {vehicle} reviewed exterior PDP photographs",
                                          "url": page, "raw_capture": capture,
                                          "source_type": "official_staging_product_page" if "stg-cms" in page else "official_product_page",
                                          "market": "VN", "language": "vi", "captured_at": now,
                                          "status": "ARCHIVED_EVIDENCE"})
            known_sources.add(source_id)
        for index, candidate in enumerate(group["images"]):
            url = candidate["url"]
            if url.rsplit("/", 1)[-1] not in html_text:
                raise ValueError(f"Reviewed media no longer occurs on {page}: {url}")
            if url in known_urls:
                continue
            response = requests.get(url, timeout=40)
            response.raise_for_status()
            if not response.headers.get("content-type", "").startswith("image/"):
                raise ValueError(f"Non-image response: {url}")
            content = response.content
            with Image.open(io.BytesIO(content)) as image:
                image.verify()
            with Image.open(io.BytesIO(content)) as image:
                width, height = image.size
            if width < 900 or height < 500:
                raise ValueError(f"Low resolution reviewed media: {url}: {width}x{height}")
            extension = Path(url.split("?", 1)[0]).suffix.lower()
            if extension not in (".webp", ".png", ".jpg", ".jpeg"):
                raise ValueError(f"Unsupported media extension: {url}")
            path = ROOT / "frontend/public/vehicles/crawl" / vehicle / f"exterior-reviewed-20261008-{index + 1}{extension}"
            path.parent.mkdir(parents=True, exist_ok=True)
            if path.exists() and path.read_bytes() != content:
                raise ValueError(f"Refusing to overwrite {path}")
            path.write_bytes(content)
            digest = hashlib.sha256(content).hexdigest()
            asset_doc["assets"].append({"id": f"{vehicle}-ext-{digest[:12]}",
                                         "vehicle_id": vehicle, "asset_type": "VEHICLE_EXTERIOR",
                                         "url": f"/vehicles/crawl/{vehicle}/{path.name}",
                                         "format": extension[1:], "color_code": None,
                                         "is_primary": False, "sort_order": 65 + index,
                                         "metadata_json": {"vehicle_id": vehicle, "source_id": source_id,
                                                           "source_url": url, "source_capture": capture,
                                                           "alt_text": candidate["alt"],
                                                           "width": width, "height": height,
                                                           "bytes": len(content), "content_sha256": digest,
                                                           "provenance": "official_product_page_reviewed",
                                                           "applicability": "model_level",
                                                           "license_status": "review_required"}})
            known_urls.add(url)
            added += 1
        print(f"{vehicle}: {len(group['images'])} reviewed candidates", flush=True)
    ASSETS.write_text(json.dumps(asset_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    SOURCES.write_text(json.dumps(source_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {added} new exterior photos")


if __name__ == "__main__":
    main()
