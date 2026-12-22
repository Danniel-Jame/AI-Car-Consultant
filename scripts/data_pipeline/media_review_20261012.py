"""Customer media review 2026-10-12: Nerio Green paints, VF 7 heavy/blurred shots.

Run with ``python -m scripts.data_pipeline.media_review_20261012`` then
``python -m scripts.data_pipeline.build_serving_catalog``,
``python -m scripts.data_pipeline.build_detail_media`` and
``python -m scripts.load_catalog``. Idempotent.

- Nerio Green: one studio set (front 3/4, side, rear 3/4) per paint. Desat
  Silver keeps the curated photos; Infinity Blanc, Jet Black and Solar Ruby
  get AI repaints of those same studio photos (labelled ``ai_concept``).
  The 800 px dealer photos leave the paint galleries (kept as lifestyle).
- VF 7: the cropped 1440x1080 close-up is dropped; 6400 px originals are
  re-encoded at 2560 px so gallery thumbnails load.
"""

import hashlib
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "frontend" / "public"
ASSETS = ROOT / "data" / "normalized" / "assets.json"
SOURCES = ROOT / "data" / "normalized" / "sources.json"
SOURCE_ID = "src_ai_paint_repaint_20261012"
MAX_WIDTH = 2560

NERIO_VIEWS = {"truoc": ("front_34", "góc trước"), "ngang": ("side", "góc ngang"), "sau": ("rear_34", "góc sau")}
NERIO_PAINTS = {"infinity_blanc": "Infinity Blanc", "jet_black": "Jet Black", "solar_ruby": "Solar Ruby"}
NERIO_DEALER_EXTERIORS = {
    "nerio_green-dealer-vinfast-nerio-green-23-jpg",
    "nerio_green-dealer-vinfast-nerio-green-14-jpg",
    "nerio_green-dealer-vinfast-nerio-green-18-jpg",
}
DROPPED_IDS = {"nerio_green-nerio_green_infinity_blanc-ai-repaint"}
VF7_BLURRED = "/vehicles/crawl/vf7/exterior-reviewed-20261008-6.webp"


def _file_meta(url: str) -> dict:
    path = PUBLIC / url.lstrip("/")
    with Image.open(path) as image:
        width, height = image.size
    data = path.read_bytes()
    return {"width": width, "height": height, "bytes": len(data), "content_sha256": hashlib.sha256(data).hexdigest()}


def _downscale(url: str) -> bool:
    path = PUBLIC / url.lstrip("/")
    with Image.open(path) as image:
        if image.width <= MAX_WIDTH:
            return False
        ratio = MAX_WIDTH / image.width
        resized = image.convert("RGBA" if image.mode == "RGBA" else "RGB").resize(
            (MAX_WIDTH, round(image.height * ratio)), Image.LANCZOS)
    resized.save(path, "WEBP", quality=86, method=6)
    return True


def _ensure_source() -> None:
    doc = json.loads(SOURCES.read_text(encoding="utf-8"))
    if any(item["source_id"] == SOURCE_ID for item in doc["sources"]):
        return
    doc["sources"].append({
        "source_id": SOURCE_ID,
        "title": "AI repaint (gpt-image-1 edit) of the curated Nerio Green studio photos for paints without studio photos",
        "url": "https://platform.openai.com/docs/guides/image-generation",
        "raw_capture": "",
        "source_type": "generated_illustration",
        "market": "VN",
        "language": "vi",
        "captured_at": "2026-10-12T00:00:00+00:00",
        "status": "ARCHIVED_EVIDENCE",
    })
    SOURCES.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    doc = json.loads(ASSETS.read_text(encoding="utf-8"))
    assets = [a for a in doc["assets"] if a["id"] not in DROPPED_IDS and a["url"] != VF7_BLURRED]

    for asset in assets:
        if asset["id"] in NERIO_DEALER_EXTERIORS:
            asset["asset_type"] = "LIFESTYLE"
            asset["color_code"] = None

    existing = {a["id"] for a in assets}
    order = 80
    for paint, label in NERIO_PAINTS.items():
        for suffix, (view, view_label) in NERIO_VIEWS.items():
            order += 1
            asset_id = f"nerio_green-{paint}-ai-studio-{suffix}"
            url = f"/vehicles/crawl/nerio_green/nerio_green_{paint}_ai_studio_goc_{suffix}.webp"
            if asset_id in existing or not (PUBLIC / url.lstrip("/")).exists():
                continue
            assets.append({
                "id": asset_id, "vehicle_id": "nerio_green", "asset_type": "VEHICLE_EXTERIOR", "url": url,
                "format": "webp", "color_code": f"nerio_green_{paint}", "is_primary": False, "sort_order": order,
                "metadata_json": {
                    "vehicle_id": "nerio_green", "source_id": SOURCE_ID, "source_url": "", "source_capture": "",
                    "alt_text": f"Phác họa AI: Nerio Green màu {label}, {view_label}",
                    **_file_meta(url),
                    "provenance": "ai_concept", "applicability": "model_level", "license_status": "generated",
                    "view": view, "derived_from": f"/vehicles/crawl/nerio_green/nerio_green_trang_bac_studio_goc_{suffix}.webp",
                },
            })

    resized = 0
    for asset in assets:
        if asset["vehicle_id"] == "vf7" and asset["url"].startswith("/vehicles/crawl/vf7/exterior-reviewed-"):
            if _downscale(asset["url"]):
                resized += 1
            asset["metadata_json"].update(_file_meta(asset["url"]))

    doc["assets"] = assets
    ASSETS.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    _ensure_source()
    print(json.dumps({"assets": len(assets), "vf7_resized": resized}))


if __name__ == "__main__":
    main()
