"""Archive vehicle images referenced by official VinFast product pages.

The script never substitutes third-party photos. It records HTTP failures so a
blocked crawl cannot be mistaken for a complete image set.
"""

import hashlib
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE_FILE = ROOT / "data/normalized/sources.json"
OUT = ROOT / "data/raw/vinfast/images"
ALLOWED_HOSTS = {"vinfastauto.com", "shop.vinfastauto.com", "static-cms-prod.vinfastauto.com"}
MAX_BYTES = 15_000_000


class Images(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = set()

    def handle_starttag(self, tag, attrs):
        if tag not in {"img", "source"}:
            return
        attrs = dict(attrs)
        for key in ("src", "data-src", "srcset", "data-srcset"):
            for candidate in attrs.get(key, "").split(","):
                url = candidate.strip().split(" ")[0]
                if url:
                    self.urls.add(url)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; P088DataAudit/1.0)"})
    with urllib.request.urlopen(req, timeout=20) as response:
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError("image exceeds size limit")
        return body, response.headers.get("Content-Type", "")


def crawl(limit_per_vehicle=5):
    sources = json.loads(SOURCE_FILE.read_text(encoding="utf-8"))["sources"]
    result = {"retrieved_at": datetime.now(UTC).isoformat(), "images": [], "errors": []}
    for source in sources:
        if source["source_type"] != "official_product_page":
            continue
        source_id = source["source_id"]
        vehicle_id = re.sub(r"^src_|_product$|_2026$", "", source_id)
        try:
            html, _ = fetch(source["url"])
            parser = Images()
            parser.feed(html.decode("utf-8", errors="replace"))
        except (OSError, ValueError) as exc:
            result["errors"].append({"source_id": source_id, "url": source["url"], "error": str(exc)})
            continue
        count = 0
        for candidate in sorted(parser.urls):
            url = urllib.parse.urljoin(source["url"], candidate)
            parsed = urllib.parse.urlparse(url)
            host = parsed.hostname or ""
            if host not in ALLOWED_HOSTS or not re.search(r"\.(?:webp|png|jpe?g)(?:$|\?)", url, re.I):
                continue
            if count >= limit_per_vehicle:
                break
            try:
                body, mime = fetch(url)
                if not mime.lower().startswith("image/"):
                    raise ValueError(f"unexpected MIME type: {mime}")
                digest = hashlib.sha256(body).hexdigest()
                suffix = Path(parsed.path).suffix.lower()
                path = OUT / vehicle_id / f"{digest[:16]}{suffix}"
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(body)
                result["images"].append({"vehicle_id": vehicle_id, "source_id": source_id,
                    "source_page": source["url"], "url": url, "path": str(path.relative_to(ROOT)),
                    "mime_type": mime, "sha256": digest, "bytes": len(body), "license_status": "review_required"})
                count += 1
            except (OSError, ValueError) as exc:
                result["errors"].append({"source_id": source_id, "url": url, "error": str(exc)})
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "manifest.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return result


if __name__ == "__main__":
    outcome = crawl()
    print(f"Downloaded {len(outcome['images'])} images; {len(outcome['errors'])} errors")
