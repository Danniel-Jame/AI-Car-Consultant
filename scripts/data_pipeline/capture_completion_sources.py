"""Capture only the direct official sources needed by the completion pass."""
import hashlib
import argparse
import json
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlparse

import requests

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/raw/vinfast/completion"
URLS = {
    "vf2.pdf": "https://static-cms-prod.vinfastauto.com/brochure_vf_2.pdf",
    "mpv7.pdf": "https://static-cms-prod.vinfastauto.com/statics/shared/05022026-Brochure-VF-MPV-7.pdf",
    "nerio.pdf": "https://static-cms-prod.vinfastauto.com/250618_nerio-green_vn_vi_1.1_svc20000368aa.pdf",
    "nerio.html": "https://shop.vinfastauto.com/vn_vi/nerio-green.html",
    "vfe34.html": "https://shop.vinfastauto.com/vn_vi/vinfast-vf-e34.html",
    "vf3.html": "https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf3",
    "ecvan.html": "https://vinfastauto.com/vn_vi/dat-coc-xe-ec-van",
    "vf9.html": "https://vinfastauto.com/vn_vi/dat-coc-xe-vf9",
    "vf7.html": "https://vinfastauto.com/vn_vi/dat-coc-xe-dien-vf7",
    "warranty.html": "https://vinfastauto.com/vn_vi/chinh-sach-bao-hanh-oto",
    "maintenance.html": "https://vinfastauto.com/vn_vi/dich-vu-bao-duong",
    "nerio_brochure.pdf": "https://shop.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/default/dw9d854c87/Document/250416_Brochure_Nerio_Green_VN.pdf",
    "vfe34_colors.html": "https://vinfastauto.com/vn_vi/vinfast-vf-e34-co-nhung-mau-sac-nao",
    "nerio_banner.webp": "https://shop.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/default/dw76572c15/landingpage/vgreen/nerio-green/nerio-green_update.webp",
    "nerio_exterior.png": "https://shop.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/default/dw9dc5cb17/landingpage/vgreen/nerio-green/nerio-green.png",
    "nerio_brochure_alt.pdf": "https://shop.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/default/dwe405bfd4/Document/250416_Brochure_Nerio_Green_VN.pdf",
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="+", choices=URLS)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    old_manifest = OUT / "captures.json"
    manifest = json.loads(old_manifest.read_text(encoding="utf-8"))["captures"] if old_manifest.exists() else []
    for name, url in URLS.items():
        if args.only and name not in args.only:
            continue
        assert urlparse(url).hostname in {"vinfastauto.com", "shop.vinfastauto.com", "static-cms-prod.vinfastauto.com"}
        item = {"url": url, "captured_at": datetime.now(UTC).isoformat(), "path": "raw/vinfast/completion/" + name}
        try:
            existing = OUT / name
            if existing.exists():
                print(name, "already captured", flush=True)
                continue
            response = requests.get(url, timeout=30, headers={"User-Agent": "Mozilla/5.0"})
            response.raise_for_status()
            if name.endswith(".pdf") and not response.content.startswith(b"%PDF"):
                raise ValueError("Not a PDF")
            (OUT / name).write_bytes(response.content)
            item.update(sha256=hashlib.sha256(response.content).hexdigest(), bytes=len(response.content))
        except (requests.RequestException, ValueError) as exc:
            item["error"] = str(exc)
        manifest.append(item)
        print(name, item.get("bytes", item.get("error")), flush=True)
    (OUT / "captures.json").write_text(json.dumps({"captures": manifest}, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
