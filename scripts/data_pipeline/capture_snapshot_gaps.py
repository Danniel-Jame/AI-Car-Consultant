"""Capture current official URLs under new IDs; never reuse historical source IDs."""
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from urllib.parse import urlparse

import requests

from scripts.data_pipeline.normalize_completion import DATA, read, write


def main():
    previous = read("quality/snapshot_previous_normalized.json")
    retained = {(f["variant_id"], f["field"]) for f in read("normalized/facts.json")["facts"]}
    needed = {f["source_id"] for f in previous["facts"]["facts"] if (f["variant_id"], f["field"]) not in retained}
    urls = sorted({s["url"] for s in previous["sources"]["sources"] if s["source_id"] in needed and
                   urlparse(s.get("url") or "").hostname in {"vinfastauto.com", "shop.vinfastauto.com", "static-cms-prod.vinfastauto.com"}})
    out = DATA / "raw/vinfast/current_snapshot"
    out.mkdir(parents=True, exist_ok=True)

    def capture(url):
        stamp = datetime.now(UTC).isoformat()
        sid = "src_current_" + hashlib.sha256((url + stamp).encode()).hexdigest()[:20]
        record = {"source_id": sid, "url": url, "captured_at": stamp, "capture_method": "direct_http_current_reverification"}
        try:
            response = requests.get(url, timeout=20, headers={"User-Agent": "Mozilla/5.0"})
            response.raise_for_status()
            suffix = ".pdf" if response.content.startswith(b"%PDF") else ".html"
            artifact = out / (sid + suffix)
            artifact.write_bytes(response.content)
            record.update(original_capture=str(artifact.relative_to(DATA)).replace("\\", "/"),
                          sha256=hashlib.sha256(response.content).hexdigest(), bytes=len(response.content))
            write("raw/vinfast/current_snapshot/" + sid + ".json", record)
        except requests.RequestException as exc:
            record["error"] = str(exc)
        return record

    with ThreadPoolExecutor(max_workers=4) as pool:
        records = list(pool.map(capture, urls))
    write("raw/vinfast/current_snapshot/captures.json", {"captures": records})
    print(json.dumps({"attempted": len(records), "captured": sum("error" not in r for r in records),
                      "failed": sum("error" in r for r in records)}))


if __name__ == "__main__":
    main()
