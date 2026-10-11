"""Fill missing width/height/bytes/content_sha256 on registered assets from the local files.

Image selection (wide banners, card art) and the completeness checks rely on these
fields; assets imported from the curated `pic/` folder were registered without them.
Existing values are never overwritten. Re-running is idempotent.
"""

import hashlib
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "data/normalized/assets.json"


def main():
    document = json.loads(ASSETS.read_text(encoding="utf-8"))
    filled = 0
    for asset in document["assets"]:
        meta = asset.setdefault("metadata_json", {})
        if all(meta.get(key) for key in ("width", "height", "bytes", "content_sha256")):
            continue
        path = ROOT / "frontend/public" / asset["url"].lstrip("/")
        if not path.is_file():
            continue
        content = path.read_bytes()
        with Image.open(path) as image:
            width, height = image.size
        meta.setdefault("width", width) if meta.get("width") else meta.update(width=width)
        meta.setdefault("height", height) if meta.get("height") else meta.update(height=height)
        if not meta.get("bytes"):
            meta["bytes"] = len(content)
        if not meta.get("content_sha256"):
            meta["content_sha256"] = hashlib.sha256(content).hexdigest()
        filled += 1
    ASSETS.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print({"filled": filled})


if __name__ == "__main__":
    main()
