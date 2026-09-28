"""Import pageAssets downloads from a rendered VinFast browser page.

Usage: python -m scripts.data_pipeline.import_browser_images MANIFEST [MANIFEST ...]
"""

import argparse
import hashlib
import json
import shutil
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/raw/vinfast/images"
SOURCE_PAGE = "https://vinfastauto.com/vn_vi"


def import_manifests(manifests):
    result = {"retrieved_at": datetime.now(UTC).isoformat(), "images": [], "errors": []}
    for manifest_path in manifests:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        for asset in manifest["assets"]:
            url = asset["url"]
            if urlparse(url).hostname != "static-cms-prod.vinfastauto.com" or asset["kind"] != "image":
                continue
            name = asset["name"].lower()
            vehicle_id = "vf8_all_new" if "all-new" in name else name.split(".")[0].lower()
            if vehicle_id not in {"vf3", "vf5", "vf6", "vf7", "vf8", "vf8_all_new", "vf9"}:
                continue
            source = Path(asset["path"])
            data = source.read_bytes()
            signature = data[:12]
            if signature.startswith(b"RIFF") and signature[8:12] == b"WEBP":
                extension, mime = ".webp", "image/webp"
            elif signature.startswith(b"\x89PNG\r\n\x1a\n"):
                extension, mime = ".png", "image/png"
            elif signature.startswith(b"\xff\xd8\xff"):
                extension, mime = ".jpg", "image/jpeg"
            else:
                result["errors"].append({"url": url, "error": "Unknown image signature"})
                continue
            digest = hashlib.sha256(data).hexdigest()
            destination = OUT / vehicle_id / (digest[:16] + extension)
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, destination)
            result["images"].append({"vehicle_id": vehicle_id, "source_page": SOURCE_PAGE,
                "url": url, "path": str(destination.relative_to(ROOT)), "mime_type": mime,
                "sha256": digest, "bytes": len(data), "license_status": "review_required"})
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "manifest.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("manifests", nargs="+", type=Path)
    args = parser.parse_args()
    outcome = import_manifests(args.manifests)
    print(f"Imported {len(outcome['images'])} images; {len(outcome['errors'])} errors")
