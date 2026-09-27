"""Download original official source files alongside reviewed extracts."""

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import requests

ROOT = Path(__file__).resolve().parents[2] / "data/raw/vinfast"
ALLOWED = {"vinfastauto.com", "shop.vinfastauto.com", "static-cms-prod.vinfastauto.com", "storage.googleapis.com"}


def main() -> None:
    seen = {}
    for path in ROOT.rglob("*.json"):
        if path.name in {"manifest.json", "archive_manifest.json"}:
            continue
        row = json.loads(path.read_text(encoding="utf-8"))
        url = row.get("url")
        if url and url not in seen:
            seen[url] = path
    manifest = []
    for url, path in seen.items():
        host = urlparse(url).hostname
        if host not in ALLOWED:
            raise ValueError(f"Unexpected source host: {host}")
        try:
            response = requests.get(url, timeout=40)
            response.raise_for_status()
            content_type = response.headers.get("Content-Type", "").split(";")[0].lower()
            suffix = ".pdf" if response.content.startswith(b"%PDF-") else ".html" if "html" in content_type else None
            if not suffix:
                raise ValueError(f"Unexpected content type: {content_type}")
            target = path.with_suffix(suffix)
            target.write_bytes(response.content)
            manifest.append({"source_id": json.loads(path.read_text(encoding="utf-8"))["source_id"],
                             "url": url, "path": target.relative_to(ROOT.parent.parent).as_posix(),
                             "sha256": hashlib.sha256(response.content).hexdigest(),
                             "content_type": content_type, "retrieved_at": datetime.now(timezone.utc).isoformat()})
            print(f"OK {target.name} {len(response.content)}")
        except (requests.RequestException, ValueError) as exc:
            manifest.append({"url": url, "error": str(exc)})
            print(f"FAILED {url}: {exc}")
    (ROOT / "archive_manifest.json").write_text(
        json.dumps({"archives": manifest}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
