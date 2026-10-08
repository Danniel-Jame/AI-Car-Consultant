"""Import reviewed 2026 VF Wild launch media and correct its release status.

The four paint renders come from VinFast's ordering page and share one camera
angle. Exterior editorial frames come from VinFast's current product page.
Two generated cabin views are explicitly marked as concepts, not source photos.
"""

import hashlib
import io
import json
from datetime import datetime, timezone
from pathlib import Path

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
NORMALIZED = ROOT / "data/normalized"
PUBLIC = ROOT / "frontend/public/vehicles/crawl/vf_wild"
RAW = ROOT / "data/raw/vinfast/detail_20261008/vf_wild"
PRODUCT_URL = "https://vinfastauto.com/vn_vi/dat-coc-xe-vf-wild"
ORDER_URL = "https://shop.vinfastauto.com/vn_vi/dat-coc-o-to-dien-vinfast.html?modelId=Products-Car-VFWILD"

PAINTS = (
    ("solar_ruby", "Solar Ruby", "CE2Q", "dwd81241d9"),
    ("stealth_gray", "Stealth Gray", "CE31", "dw1fadad37"),
    ("jet_black", "Jet Black", "CE11", "dwd6f8db6c"),
    ("infinity_blanc", "Infinity Blanc", "CE18", "dw282f10c9"),
)

EXTERIORS = (
    ("desert-side", "https://static-cms-prod.vinfastauto.com/statics/wild-2026/vh-desert-car.webp", "VF Wild nhìn ngang khi chạy trên cát"),
    ("canyon-rear", "https://static-cms-prod.vinfastauto.com/ext-canyon-19092026.webp", "VF Wild nhìn từ phía sau trên đường núi"),
    ("dust-rear", "https://static-cms-prod.vinfastauto.com/statics/wild-2026/ext-dust.webp", "VF Wild chạy trên đường cát, góc sau"),
    ("night-front", "https://static-cms-prod.vinfastauto.com/statics/wild-2026/reev-night-car.webp", "VF Wild dưới trời đêm, góc trước"),
    ("wheel-front", "https://static-cms-prod.vinfastauto.com/statics/wild-2026/ext-slide1-mobile.webp", "Cận cảnh bánh trước và thân xe VF Wild"),
)

INTERIORS = (
    ("front-cabin", "https://static-cms-prod.vinfastauto.com/statics/wild-2026/interior-banner-2.webp", "Khoang lái VF Wild nhìn từ hàng ghế sau"),
    ("front-seat", "https://static-cms-prod.vinfastauto.com/statics/wild-2026/interior-seat-photo.webp", "Khoang lái VF Wild nhìn từ ghế phụ"),
)

CONCEPTS = (
    ("rear", "interior-rear-concept-ai.png", "Phác họa AI: hàng ghế sau VF Wild"),
    ("door", "interior-door-concept-ai.png", "Phác họa AI: ốp cửa và ghế phụ VF Wild"),
)


def read(name):
    return json.loads((NORMALIZED / name).read_text(encoding="utf-8"))


def write(name, document):
    (NORMALIZED / name).write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def download(url):
    response = requests.get(url, timeout=40)
    response.raise_for_status()
    if not response.headers.get("content-type", "").startswith("image/"):
        raise ValueError(f"Expected image: {url}")
    return response.content


def asset(identifier, kind, content, filename, source_id, source_url, capture, alt, color_code=None, provenance="official_product_page_image"):
    with Image.open(io.BytesIO(content)) as image:
        image.verify()
    with Image.open(io.BytesIO(content)) as image:
        width, height = image.size
    if width < 900 or height < 500:
        raise ValueError(f"VF Wild media too small: {filename} {width}x{height}")
    target = PUBLIC / filename
    if target.exists() and target.read_bytes() != content:
        raise ValueError(f"Refusing to replace {target}")
    target.write_bytes(content)
    return {"id": identifier, "vehicle_id": "vf_wild", "asset_type": kind,
            "url": f"/vehicles/crawl/vf_wild/{filename}", "format": target.suffix[1:],
            "color_code": color_code, "is_primary": False, "sort_order": 55,
            "metadata_json": {"vehicle_id": "vf_wild", "source_id": source_id,
                              "source_url": source_url, "source_capture": capture,
                              "alt_text": alt, "width": width, "height": height,
                              "bytes": len(content), "content_sha256": hashlib.sha256(content).hexdigest(),
                              "provenance": provenance, "applicability": "model_level",
                              "license_status": "review_required" if provenance != "ai_concept" else "generated"}}


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    product_html = requests.get(PRODUCT_URL, timeout=40).content
    order_html = requests.get(ORDER_URL, timeout=40).content
    (RAW / "product.html").write_bytes(product_html)
    (RAW / "order.html").write_bytes(order_html)
    order_text = order_html.decode("utf-8", errors="replace")
    product_text = product_html.decode("utf-8", errors="replace")
    if "860.000.000" not in product_text or "VFWILD" not in order_text:
        raise ValueError("Launch evidence missing from captured pages")

    vehicles = read("vehicles.json")
    variants = read("variants.json")
    colors = read("colors.json")
    assets = read("assets.json")
    sources = read("sources.json")
    now = datetime.now(timezone.utc).isoformat()
    vehicle = next(v for v in vehicles["vehicles"] if v["vehicle_id"] == "vf_wild")
    variant = next(v for v in variants["variants"] if v["variant_id"] == "vf_wild_base")
    vehicle["status"] = variant["status"] = "CURRENT"
    source_id = "src_vf_wild_order_colors_20261008"
    if not any(s["source_id"] == source_id for s in sources["sources"]):
        sources["sources"].append({"source_id": source_id, "title": "VinFast VF Wild ordering color renders", "url": ORDER_URL,
                                   "raw_capture": "raw/vinfast/detail_20261008/vf_wild/order.html",
                                   "source_type": "official_order_page", "market": "VN", "language": "vi",
                                   "captured_at": now, "status": "ARCHIVED_EVIDENCE"})
    if not any(s["source_id"] == "src_vf_wild_ai_concept_20261008" for s in sources["sources"]):
        sources["sources"].append({"source_id": "src_vf_wild_ai_concept_20261008",
                                   "title": "Illustrative VF Wild cabin views generated from official product reference",
                                   "url": PRODUCT_URL,
                                   "raw_capture": "raw/vinfast/detail_20261008/vf_wild/product.html",
                                   "source_type": "generated_illustration", "market": "VN", "language": "vi",
                                   "captured_at": now, "status": "ARCHIVED_EVIDENCE"})
    known_assets = {a["id"] for a in assets["assets"]}
    known_colors = {c["color_id"] for c in colors["colors"]}
    for slug, display, code, revision in PAINTS:
        color_id = f"vf_wild_{slug}"
        url = f"https://shop.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/default/{revision}/images/VFWILD/HJ01V/{code}.webp"
        if url not in order_text:
            raise ValueError(f"Color render absent from official order page: {url}")
        filename = f"{color_id}.webp"
        new_asset = asset(f"vf_wild-official-{slug}", "VEHICLE_COLOR", download(url), filename,
                          source_id, url, "raw/vinfast/detail_20261008/vf_wild/order.html",
                          f"VF Wild màu {display}", color_id, "official_order_color_render")
        if new_asset["id"] not in known_assets:
            assets["assets"].append(new_asset)
        color_row = next((color for color in colors["colors"] if color["color_id"] == color_id), None)
        if color_row is None:
            color_row = {"color_id": color_id, "vehicle_id": "vf_wild", "display_name": display,
                         "type": "exterior", "available_variants": ["vf_wild_base"],
                         "image_url": new_asset["url"], "source_id": source_id,
                         "verification_status": "VERIFIED", "origin": "OFFICIAL_ORDER_PAGE",
                         "captured_at": now}
            colors["colors"].append(color_row)
        color_row["hex"] = None
        color_row["approximate_color"] = False
        color_row["source_locator"] = {"capture": "raw/vinfast/detail_20261008/vf_wild/order.html",
                                       "desktop_image_url": url, "code": code}
    for slug, url, alt in EXTERIORS:
        if url.split("/")[-1] not in product_text:
            raise ValueError(f"Exterior image absent from product page: {url}")
        new_asset = asset(f"vf_wild-exterior-{slug}", "VEHICLE_EXTERIOR", download(url),
                          f"exterior-{slug}.webp", "src_vf_wild_product_page_2026", url,
                          "raw/vinfast/detail_20261008/vf_wild/product.html", alt)
        if new_asset["id"] not in known_assets:
            assets["assets"].append(new_asset)
    for slug, url, alt in INTERIORS:
        if url.split("/")[-1] not in product_text:
            raise ValueError(f"Interior image absent from product page: {url}")
        new_asset = asset(f"vf_wild-interior-{slug}", "VEHICLE_INTERIOR", download(url),
                          f"interior-{slug}.webp", "src_vf_wild_product_page_2026", url,
                          "raw/vinfast/detail_20261008/vf_wild/product.html", alt)
        if new_asset["id"] not in known_assets and not any(a.get("metadata_json", {}).get("source_url") == url for a in assets["assets"]):
            assets["assets"].append(new_asset)
    for slug, filename, alt in CONCEPTS:
        new_asset = asset(f"vf_wild-interior-concept-{slug}", "VEHICLE_INTERIOR",
                          (PUBLIC / filename).read_bytes(), filename, "src_vf_wild_ai_concept_20261008", "", "", alt,
                          provenance="ai_concept")
        if new_asset["id"] not in known_assets:
            assets["assets"].append(new_asset)
    for name, document in (("vehicles.json", vehicles), ("variants.json", variants), ("colors.json", colors),
                           ("assets.json", assets), ("sources.json", sources)):
        write(name, document)
    print("VF Wild: CURRENT, 4 matched paints, 5 official exteriors, 2 official + 2 AI concept interiors")


if __name__ == "__main__":
    main()
