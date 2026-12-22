"""Import color photographs already identified in archived official PDP captures.

Only colors with an exact official image URL in normalized/colors.json are
eligible. Existing assets are left untouched. Run explicitly, then rebuild the
serving catalog and reload it through the normal loader.
"""

import hashlib
import io
import json
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
COLORS = ROOT / "data/normalized/colors.json"
ASSETS = ROOT / "data/normalized/assets.json"
PUBLIC = ROOT / "frontend/public/vehicles/crawl"
VEHICLES = {"vf8", "vf8_all_new"}


def main():
    colors = json.loads(COLORS.read_text(encoding="utf-8"))["colors"]
    document = json.loads(ASSETS.read_text(encoding="utf-8"))
    assets = document["assets"]
    present = {asset.get("color_code") for asset in assets if asset["asset_type"] == "VEHICLE_COLOR"}
    added = 0
    for color in colors:
        vehicle_id = color["vehicle_id"]
        locator = color.get("source_locator") or {}
        source_url = locator.get("desktop_image_url")
        if vehicle_id not in VEHICLES or not source_url or color["color_id"] in present:
            continue
        request = urllib.request.Request(source_url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(request, timeout=30) as response:
            if not response.headers.get("Content-Type", "").startswith("image/"):
                raise ValueError(f"Non-image response for {color['color_id']}")
            content = response.read()
        with Image.open(io.BytesIO(content)) as image:
            image.verify()
        with Image.open(io.BytesIO(content)) as image:
            width, height = image.size
        if width < 600 or height < 300:
            raise ValueError(f"Unexpected small image for {color['color_id']}: {width}x{height}")
        target = PUBLIC / vehicle_id / f"{color['color_id']}.webp"
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists() and target.read_bytes() != content:
            raise ValueError(f"Refusing to overwrite existing media: {target}")
        target.write_bytes(content)
        assets.append({
            "id": f"{vehicle_id}-official-{color['color_id']}",
            "vehicle_id": vehicle_id,
            "asset_type": "VEHICLE_COLOR",
            "url": f"/vehicles/crawl/{vehicle_id}/{target.name}",
            "format": "webp",
            "color_code": color["color_id"],
            "is_primary": False,
            "sort_order": 50 + added,
            "metadata_json": {
                "vehicle_id": vehicle_id,
                "source_id": color["source_id"],
                "source_url": source_url,
                "source_capture": locator["capture"],
                "alt_text": locator.get("alt", color["display_name"]),
                "width": width,
                "height": height,
                "bytes": len(content),
                "content_sha256": hashlib.sha256(content).hexdigest(),
                "provenance": "official_capture_verified",
                "license_status": "review_required",
            },
        })
        added += 1
    ASSETS.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {added} official color images")


if __name__ == "__main__":
    main()
