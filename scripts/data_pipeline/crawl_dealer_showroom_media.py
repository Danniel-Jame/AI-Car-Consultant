"""Capture vehicle galleries and reference specs from public VinFast dealer pages.

Dealer pages are used as image references and supplementary spec evidence. This
script never silently promotes their spec values over canonical catalog facts.
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
OUT = DATA / "raw/vinfast/showrooms"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; VinFastCatalogResearch/1.0)"}
TIMEOUT = 30

# Direct public product pages from two VinFast dealer/showroom sites in Da Nang.
# The user-provided Danang domain is the primary gallery source; the second is
# used where it has a stronger model-specific gallery.
PAGES = {
    "vf2": ["https://vinfast.danang.vn/product/vinfast-vf-2/", "https://vinfastauto-danang.vn/san-pham/vinfast-vf-2/"],
    "vf3": ["https://vinfast.danang.vn/product/vinfast-vf-3/", "https://vinfastauto-danang.vn/san-pham/vinfast-vf-3/"],
    "vf5": ["https://vinfast.danang.vn/product/vinfast-vf-5/", "https://vinfastauto-danang.vn/san-pham/vinfast-vf-5/"],
    "vf6": ["https://vinfast.danang.vn/product/vinfast-vf-6/", "https://vinfastauto-danang.vn/san-pham/vinfast-vf-6/"],
    "vf7": ["https://vinfast.danang.vn/product/vinfast-vf-7/", "https://vinfastauto-danang.vn/san-pham/vinfast-vf-7/"],
    "vf8": ["https://vinfast.danang.vn/product/vinfast-vf-8/", "https://vinfastauto-danang.vn/san-pham/vinfast-vf-8/"],
    "vf8_all_new": ["https://vinfast.danang.vn/product/vinfast-vf-8-the-all-new/", "https://vinfastauto-danang.vn/san-pham/vinfast-vf-8-all-new/"],
    "vf9": ["https://vinfast.danang.vn/product/vinfast-vf-9/", "https://vinfastauto-danang.vn/san-pham/vinfast-vf-9/"],
    "vf_mpv7": ["https://vinfast.danang.vn/product/vf-mpv-7/", "https://vinfastauto-danang.vn/san-pham/vinfast-mpv-7/"],
    "vf_wild": ["https://vinfast.danang.vn/product/vinfast-vf-wild/"],
    "minio_green": ["https://vinfast.danang.vn/product/minio-green/", "https://vinfastauto-danang.vn/san-pham/vinfast-minio-green/"],
    "herio_green": ["https://vinfast.danang.vn/product/herio-green/", "https://vinfastauto-danang.vn/san-pham/vinfast-herio-green/"],
    "nerio_green": ["https://vinfast.danang.vn/product/nerio-green/"],
    "limo_green": ["https://vinfast.danang.vn/product/limo-green/", "https://vinfastauto-danang.vn/san-pham/vinfast-limo-green/"],
    "ecvan": ["https://vinfast.danang.vn/product/vinfast-ec-van/", "https://vinfastauto-danang.vn/san-pham/vinfast-ec-van/"],
    "vinbus": [],
    "lac_hong_900lx": [],
    "lac_hong_800s": [],
    "lac_hong_900s": [],
    "vfe34": [],
}

SOURCE_INFO = {
    "src_showroom_danang_2026": ("https://vinfast.danang.vn/", "VinFast Đà Nẵng dealer product pages"),
    "src_showroom_auto_danang_2026": ("https://vinfastauto-danang.vn/", "VinFast Đà Nẵng dealer product pages (second showroom site)"),
}


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = ""
        self.in_title = False
        self.images = []
        self.tables = []
        self._table = None
        self._row = None
        self._cell = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title": self.in_title = True
        if tag == "img":
            candidates = [a.get(k) for k in ("data-large_image", "data-src", "data-lazy-src", "src")]
            candidates += [x.strip().split(" ")[0] for x in (a.get("srcset") or "").split(",") if x.strip()]
            self.images.append({"urls": [x for x in candidates if x], "alt": a.get("alt") or "", "class": a.get("class") or ""})
        if tag == "table": self._table = []
        if self._table is not None and tag == "tr": self._row = []
        if self._row is not None and tag in {"td", "th"}: self._cell = ""

    def handle_endtag(self, tag):
        if tag == "title": self.in_title = False
        if self._row is not None and tag == "tr":
            self._table.append(self._row); self._row = None
        if self._table is not None and tag == "table":
            if self._table: self.tables.append(self._table)
            self._table = None
        if self._cell is not None and tag in {"td", "th"}:
            self._row.append(re.sub(r"\s+", " ", self._cell).strip()); self._cell = None

    def handle_data(self, data):
        if self.in_title: self.title += data
        if self._cell is not None: self._cell += data


def json_write(path: Path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def image_candidates(page: Page, page_url: str, vehicle_id: str):
    chosen = []
    for item in page.images:
        alt = item["alt"].lower()
        for url in item["urls"]:
            url = urljoin(page_url, url)
            parsed = urlparse(url)
            if parsed.scheme not in {"http", "https"} or not parsed.path:
                continue
            path = parsed.path.lower()
            if not any(ext in path for ext in (".jpg", ".jpeg", ".png", ".webp")):
                continue
            if "wp-content/uploads" not in path and "upload/" not in path:
                continue
            if any(word in path for word in ("logo", "icon", "banner", "slider", "phone", "placeholder", "loading")):
                continue
            # Retain model-specific car, interior, and detail images. Reject
            # graphic diagrams and cross-linked vehicles by filename / alt.
            text = (path + " " + alt).casefold()
            if any(word in text for word in ("adas", "tui-khi", "infographic", "so-do", "so_do", "chinh-sach")):
                continue
            dedupe = url.split("?")[0]
            if dedupe not in {x["url"].split("?")[0] for x in chosen}:
                chosen.append({"url": url, "alt": item["alt"]})
            break
    return chosen[:12]


def main():
    session = requests.Session()
    captures = []
    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    for vehicle_id, urls in PAGES.items():
        for page_index, url in enumerate(urls):
            site = "danang" if "vinfast.danang.vn" in url else "auto_danang"
            capture_id = f"{vehicle_id}_{site}"
            dest = OUT / vehicle_id / site
            result = {"capture_id": capture_id, "vehicle_id": vehicle_id, "source_id": "src_showroom_danang_2026" if site == "danang" else "src_showroom_auto_danang_2026", "url": url, "retrieved_at": now, "status_code": None, "images": [], "spec_tables": [], "error": None}
            try:
                response = session.get(url, headers=HEADERS, timeout=TIMEOUT)
                result["status_code"] = response.status_code
                if response.status_code != 200 or "text/html" not in response.headers.get("Content-Type", ""):
                    result["error"] = f"HTTP {response.status_code} / non-HTML response"
                    captures.append(result); continue
                dest.mkdir(parents=True, exist_ok=True)
                html_path = dest / "page.html"
                html_path.write_bytes(response.content)
                page = Page(); page.feed(response.text)
                result.update({"title": re.sub(r"\s+", " ", page.title).strip(), "raw_capture": str(html_path.relative_to(DATA)).replace("\\", "/"), "html_sha256": hashlib.sha256(response.content).hexdigest(), "spec_tables": page.tables})
                for index, candidate in enumerate(image_candidates(page, response.url, vehicle_id)):
                    try:
                        img_response = session.get(candidate["url"], headers=HEADERS, timeout=TIMEOUT)
                        img_response.raise_for_status()
                        content_type = img_response.headers.get("Content-Type", "")
                        if not content_type.startswith("image/") or len(img_response.content) < 12000:
                            continue
                        suffix = Path(urlparse(candidate["url"]).path).suffix.lower() or ".img"
                        filename = f"{index:02d}_{hashlib.sha256(candidate['url'].encode()).hexdigest()[:10]}{suffix}"
                        image_path = dest / "images" / filename
                        image_path.parent.mkdir(parents=True, exist_ok=True)
                        image_path.write_bytes(img_response.content)
                        with Image.open(image_path) as image:
                            width, height = image.size
                            fmt = image.format
                        if width < 500 or height < 250:
                            image_path.unlink(); continue
                        result["images"].append({"url": candidate["url"], "alt": candidate["alt"], "path": str(image_path.relative_to(DATA)).replace("\\", "/"), "sha256": hashlib.sha256(img_response.content).hexdigest(), "bytes": len(img_response.content), "width": width, "height": height, "format": fmt})
                    except Exception as error:
                        result["images"].append({"url": candidate["url"], "alt": candidate["alt"], "error": str(error)[:240]})
                json_write(dest / "capture.json", result)
            except Exception as error:
                result["error"] = f"{type(error).__name__}: {error}"[:300]
            captures.append(result)
            print(f"{vehicle_id:14} {site:12} http={result['status_code']} images={sum('path' in i for i in result['images'])} error={result['error'] or '-'}")
    json_write(OUT / "manifest.json", {"retrieved_at": now, "scope": "public VinFast dealer product pages; images are reference only; dealer specification tables are not auto-promoted", "captures": captures})
    # Append, rather than replace, existing source records to preserve owner data.
    sources_doc = json.loads((DATA / "normalized/sources.json").read_text(encoding="utf-8"))
    source_rows = sources_doc["sources"]
    known = {s["source_id"] for s in source_rows}
    for sid, (url, title) in SOURCE_INFO.items():
        if sid not in known:
            source_rows.append({"source_id": sid, "source_type": "dealer_showroom_product_page", "url": url, "title": title, "market": "VN", "language": "vi", "status": "CRAWLED_REFERENCE", "retrieved_at": now, "raw_capture": "raw/vinfast/showrooms/manifest.json", "captured_at": now[:10]})
    json_write(DATA / "normalized/sources.json", sources_doc)
    json_write(DATA / "processed/sources.json", sources_doc)
    print(f"Captured {len(captures)} page records")


if __name__ == "__main__":
    main()
