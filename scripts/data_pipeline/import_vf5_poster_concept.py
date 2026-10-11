"""Register a clearly labelled VF 5 AI editorial scene from a color reference."""

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "data/normalized/assets.json"
SOURCES = ROOT / "data/normalized/sources.json"
IMAGE = ROOT / "frontend/public/vehicles/crawl/vf5/exterior-city-concept-ai.png"
SOURCE_ID = "src_vf5_city_poster_concept_20261008"


def main():
    assets = json.loads(ASSETS.read_text(encoding="utf-8"))
    sources = json.loads(SOURCES.read_text(encoding="utf-8"))
    content = IMAGE.read_bytes()
    with Image.open(IMAGE) as image:
        width, height = image.size
    now = datetime.now(timezone.utc).isoformat()
    if not any(source["source_id"] == SOURCE_ID for source in sources["sources"]):
        sources["sources"].append({"source_id": SOURCE_ID,
                                   "title": "VF 5 AI editorial poster based on official color reference",
                                   "url": "https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf5",
                                   "raw_capture": "raw/vinfast/detail_20261007/interior/vf5.html",
                                   "source_type": "generated_illustration", "market": "VN", "language": "vi",
                                   "captured_at": now, "status": "ARCHIVED_EVIDENCE"})
    if not any(asset["id"] == "vf5-exterior-city-concept-ai" for asset in assets["assets"]):
        assets["assets"].append({"id": "vf5-exterior-city-concept-ai", "vehicle_id": "vf5",
                                 "asset_type": "VEHICLE_EXTERIOR",
                                 "url": "/vehicles/crawl/vf5/exterior-city-concept-ai.png",
                                 "format": "png", "color_code": None, "is_primary": False,
                                 "sort_order": 80,
                                 "metadata_json": {"vehicle_id": "vf5", "source_id": SOURCE_ID,
                                                   "alt_text": "Phác họa AI: VF 5 màu đỏ trên đường phố lúc chạng vạng",
                                                   "width": width, "height": height, "bytes": len(content),
                                                   "content_sha256": hashlib.sha256(content).hexdigest(),
                                                   "provenance": "ai_concept", "applicability": "model_level",
                                                   "license_status": "generated"}})
    ASSETS.write_text(json.dumps(assets, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    SOURCES.write_text(json.dumps(sources, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
