"""Register official deposit-configurator renders (front 3/4, one per paint).

Source: shop.vinfastauto.com deposit configurator, archived 2026-10-11 under
data/raw/vinfast/configurator_20261011 with a manifest mapping each
configurator color code to a catalog color. Every render was compared to the
catalog color swatch before import; `alias` marks codes whose configurator
name differs from the catalog name but whose paint matches the swatch.
Re-running is idempotent.
"""

import hashlib
import json
import shutil
from datetime import UTC, datetime
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data/raw/vinfast/configurator_20261011"
ASSETS = ROOT / "data/normalized/assets.json"
SOURCES = ROOT / "data/normalized/sources.json"
SOURCE_ID = "src_vinfast_shop_configurator_20261011"
SOURCE_URL = "https://shop.vinfastauto.com/vn_vi/dat-coc-o-to-dien-vinfast.html"


def main():
    manifest = json.loads((RAW / "manifest.json").read_text(encoding="utf-8"))
    assets = json.loads(ASSETS.read_text(encoding="utf-8"))
    sources = json.loads(SOURCES.read_text(encoding="utf-8"))
    colors = {c["color_id"]: c for c in json.loads((ROOT / "data/normalized/colors.json").read_text(encoding="utf-8"))["colors"]}
    if not any(s["source_id"] == SOURCE_ID for s in sources["sources"]):
        sources["sources"].append({"source_id": SOURCE_ID, "title": "VinFast deposit configurator exterior renders",
                                   "url": SOURCE_URL, "raw_capture": "raw/vinfast/configurator_20261011/manifest.json",
                                   "source_type": "official_configurator", "market": "VN", "language": "vi",
                                   "captured_at": datetime.now(UTC).isoformat(), "status": "ARCHIVED_EVIDENCE"})
    existing = {a["id"] for a in assets["assets"]}
    hashes = {a["metadata_json"].get("content_sha256") for a in assets["assets"]}
    added = 0
    for item in manifest:
        if item["sha256"] in hashes:
            continue  # already registered (e.g. VF Wild swatches came from this configurator)
        vehicle_id, color_id = item["vehicle_id"], item["color_id"]
        if colors[color_id]["vehicle_id"] != vehicle_id:
            raise ValueError(f"{color_id} does not belong to {vehicle_id}")
        asset_id = f"{vehicle_id}-configurator-{item['code'].lower()}"
        if asset_id in existing:
            continue
        source = RAW / item["raw_file"]
        url = f"/vehicles/crawl/{vehicle_id}/configurator-{item['code'].lower()}.webp"
        target = ROOT / "frontend/public" / url.lstrip("/")
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        content = target.read_bytes()
        with Image.open(target) as image:
            width, height = image.size
        assets["assets"].append({
            "id": asset_id, "vehicle_id": vehicle_id, "asset_type": "VEHICLE_EXTERIOR", "url": url,
            "format": "webp", "color_code": color_id, "is_primary": False, "sort_order": 0,
            "metadata_json": {
                "vehicle_id": vehicle_id, "source_id": SOURCE_ID, "source_url": item["url"],
                "source_capture": f"raw/vinfast/configurator_20261011/{item['raw_file']}",
                "alt_text": f"VinFast {colors[color_id]['display_name']} — góc 3/4 trước",
                "width": width, "height": height, "bytes": len(content),
                "content_sha256": hashlib.sha256(content).hexdigest(),
                "provenance": "official_configurator_render", "configurator_code": item["code"],
                "configurator_name": item["name"], "paint_review": "2026-10-11-visual",
                **({"paint_alias": True} if item.get("alias") else {}),
            },
        })
        added += 1
    ASSETS.write_text(json.dumps(assets, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    SOURCES.write_text(json.dumps(sources, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print({"added": added})


if __name__ == "__main__":
    main()
