"""Repair VERIFIED rows whose cited source does not contain the value (audit 2026-10-12).

The 2026-10-12 catalog refresh labelled some VF e34, VF Wild, VF 2, VF 8 The All New,
VF 9 Plus 7, VF 7 Plus panoramic and Lạc Hồng rows VERIFIED against the official
comparison dataset or the 2026-09-19 price policy, but neither archived document
contains them. Owner decision 2026-10-12: keep a value only where an archived official
document states it; otherwise remove the claim so the UI shows it as unpublished.

1. Rows backed by another archived official document are re-pointed to an exact excerpt
   (fail-closed against the original bytes, like import_reviewed_refresh).
2. Rows covered by the 2026-10-12 comparison dataset are dropped and re-derived by
   derive_features_from_specs from that dataset's own text.
3. Rows with no archived source are removed (features, Lạc Hồng prices) or demoted to
   UNVERIFIED (colors, whose names still label served photographs).
Then processed prices/colors are mirrored and the serving catalog is rebuilt.
"""

import argparse
import json
from pathlib import Path

from scripts.data_pipeline import derive_features_from_specs
from scripts.data_pipeline.build_serving_catalog import OUTPUT as CATALOG
from scripts.data_pipeline.build_serving_catalog import build as build_catalog
from scripts.data_pipeline.import_reviewed_refresh import check_excerpt

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
REVIEWED = "raw/vinfast/review_20261012/reviewed_source_repair.json"

SOURCES = {
    "src_review_20261012_vfe34_overview": {
        "url": "https://vinfastauto.com/vn_vi/tong-quan-o-to-dien-vinfast-vf-e34",
        "edition": "VinFast VF e34 official overview article, safety and cabin feature list (archived 2026-10-07)",
        "original_capture": "raw/vinfast/detail_20261007/interior/vfe34.html",
        "sha256": "1b1fca7108307bebd0167ed81809030b77bceba026898b08f4c532f048732f1e",
        "captured_at": "2026-10-07T05:25:01.774527+00:00"},
    "src_review_20261012_vfe34_brochure": {
        "url": "https://reserve.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/vi_VN/dw149c4ab6/Document/VF.e34.Brochure_ver.pdf",
        "edition": "VinFast VF e34 historical LFP brochure, specification page (archived 2026-10-06)",
        "original_capture": "raw/vinfast/refresh_20261006/e34_pdf.pdf",
        "sha256": "a2ef3f13231d341377d6aafbeb5ae0f57a762fc330b61168c05ca08855aa770f",
        "captured_at": "2026-10-06T15:16:03.651047+00:00"},
    "src_review_20261012_vfe34_shop_price": {
        "url": "https://shop.vinfastauto.com/vn_vi/dat-coc-o-to-dien-vinfast.html?modelId=Products-Car-VFWILD",
        "edition": "VinFast online shop order page listing VF e34 SMART from 710.000.000 VNĐ (archived 2026-10-07)",
        "original_capture": "raw/vinfast/detail_20261008/vf_wild/order.html",
        "sha256": "21890389df59cdf604e9e9e234bae909d29b1b19024d7535d229d54fa5eaee92",
        "captured_at": "2026-10-07T19:26:02.890567+00:00"},
    "src_review_20261012_price_policy_vf7_glass": {
        "url": "https://static-cms-prod.vinfastauto.com/20260919_thong-bao-chinh-sach-gia-ban-cac-dong-xe-vinfast-thang-09.2026.pdf",
        "edition": "VinFast price policy effective 2026-09-19; VF 7 Plus is sold as separate trần thép and trần kính configurations",
        "original_capture": "raw/vinfast/general/price_policy.pdf",
        "sha256": "637b4ea23faad334a0076398a74f4fa99d2b3b976cab5912a1858013fc0bc774",
        "captured_at": "2026-09-27T04:30:35.338421+00:00"},
}

E34 = "vfe34_base"
SECTIONS = [
    {"source_id": "src_review_20261012_vfe34_overview", "locator": "vfe34_overview_safety",
     "excerpt": "Hệ thống chống bó cứng phanh (ABS) . Hệ thống cân bằng điện tử (ESC). Hỗ trợ phanh khẩn cấp (BA). "
                "Chức năng phân phối lực phanh điện tử (EBD). Chức năng kiểm soát lực kéo (TCS). Hỗ trợ khởi hành ngang dốc (HSA)",
     "features_by_variant": {E34: {"abs": True, "esc": True, "brake_assist": True, "ebd": True,
                                   "traction_control": True, "hill_start_assist": True}}},
    {"source_id": "src_review_20261012_vfe34_overview", "locator": "vfe34_overview_adas",
     "excerpt": "Cảnh báo chệch làn . Cảnh báo điểm mù.",
     "features_by_variant": {E34: {"blind_spot_warning": True}}},
    {"source_id": "src_review_20261012_vfe34_overview", "locator": "vfe34_overview_steering",
     "excerpt": "Vô lăng xe được bọc bằng da và tích hợp các chức năng điều khiển và kiểm soát hành trình.",
     "features_by_variant": {E34: {"cruise_control": True}}},
    {"source_id": "src_review_20261012_vfe34_overview", "locator": "vfe34_overview_assistant",
     "excerpt": "tương tác trực tiếp với Trợ lý ảo",
     "features_by_variant": {E34: {"voice_assistant": True}}},
    {"source_id": "src_review_20261012_vfe34_brochure", "locator": "vfe34_brochure_p5_regen", "page": 5,
     "excerpt": "Hệ thống phanh tái sinh Có (thấp, cao)",
     "features_by_variant": {E34: {"regenerative_braking": True}}},
    {"source_id": "src_review_20261012_vfe34_shop_price", "locator": "vfe34_shop_smart_price",
     "excerpt": "Phiên bản xe VF e34 SMART Chỉ từ 710.000.000 VNĐ",
     "prices_by_variant": {E34: {"list_vnd": 710000000}}},
    {"source_id": "src_review_20261012_price_policy_vf7_glass", "locator": "price_policy_p7_vf7_glass", "page": 7,
     "excerpt": "VF 7 Plus – trần kính 1 cầu (FWD) 2 cầu (AWD)",
     "features_by_variant": {"vf7_plus_panoramic": {"panoramic_glass_roof": True}}},
]

# Covered by the 2026-10-12 comparison dataset (spec_groups); derive_features_from_specs refills them.
REDERIVE = [
    ("vf_wild_base", f) for f in ("abs", "brake_assist", "cruise_control", "ebd", "esc", "hill_start_assist", "traction_control")
] + [
    ("vf8_all_new_base", f) for f in ("abs", "ebd", "traction_control")
] + [("vf2_base", "hill_start_assist"), ("vf9_plus_7", "rear_8_in_display")]

# No archived document states these; the state is removed (unknown).
UNSOURCED_FEATURES = [
    ("vfe34_base", "rear_camera"), ("vfe34_base", "rear_parking_assist"), ("vf_wild_base", "regenerative_braking"),
] + [("lac_hong_900lx_base", f) for f in ("abs", "camera_360", "ebd", "traction_control")]

# Lạc Hồng 800S/900S are announced for 2027 and 900LX is special-order; no archived MSRP exists.
UNSOURCED_PRICES = ["lac_hong_800s_base", "lac_hong_900s_base", "lac_hong_900lx_base"]

UNSOURCED_COLORS = [
    "lh800s_imperial_black", "lh800s_platinum_white", "lh900lx_armor_silver", "lh900lx_presidential_black",
    "lh900s_imperial_black", "lh900s_platinum_white", "nerio_green_desat_silver", "nerio_green_infinity_blanc",
    "nerio_green_jet_black", "nerio_green_solar_ruby",
]


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def write(name, document):
    (DATA / name).write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def locator(section):
    source = SOURCES[section["source_id"]]
    return {"capture": REVIEWED, "section": section["locator"], "original": source["original_capture"],
            **({"page": section["page"]} if "page" in section else {})}


def mirror(processed, normalized, key, document_key):
    """Copy normalized rows into the processed copy the audit compares; keep processed-only rows."""
    rows = {row[key]: row for row in normalized[document_key]}
    out = [rows.pop(row[key], row) for row in processed[document_key]]
    processed[document_key] = out + list(rows.values())
    return processed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    sources = {sid: {"source_id": sid, **row} for sid, row in SOURCES.items()}
    for section in SECTIONS:
        check_excerpt(sources[section["source_id"]], section, DATA)

    features_doc, prices_doc = read("normalized/features.json"), read("normalized/prices.json")
    colors_doc, variants_doc = read("normalized/colors.json"), read("normalized/variants.json")
    sources_doc = read("normalized/sources.json")
    features = {f["feature_id"]: f for f in features_doc["features"]}
    variants = {v["variant_id"]: v for v in variants_doc["variants"]}

    for variant_id, feature_id in REDERIVE + UNSOURCED_FEATURES:
        features[feature_id]["availability"].pop(variant_id, None)
    prices_doc["prices"] = [p for p in prices_doc["prices"] if p["variant_id"] not in UNSOURCED_PRICES]
    for color in colors_doc["colors"]:
        if color["color_id"] in UNSOURCED_COLORS:
            color["verification_status"] = "UNVERIFIED"
            color.pop("source_id", None)
            color.pop("source_locator", None)
            color["verification_note"] = "No archived official document lists this color (audit 2026-10-12)."

    prices = {p["variant_id"]: p for p in prices_doc["prices"]}
    for section in SECTIONS:
        sid = section["source_id"]
        for variant_id, values in section.get("features_by_variant", {}).items():
            for feature_id, available in values.items():
                features[feature_id]["availability"][variant_id] = {
                    "available": available, "value": available, "equipment": "standard",
                    "verification_status": "VERIFIED", "source_id": sid, "source_locator": locator(section),
                    "captured_at": SOURCES[sid]["captured_at"]}
        for variant_id, values in section.get("prices_by_variant", {}).items():
            if prices[variant_id]["list_vnd"] != values["list_vnd"]:
                raise ValueError(f"Reviewed price differs from normalized price: {variant_id}")
            prices[variant_id].update(source_id=sid, source_locator={**locator(section), "page": section["locator"]},
                                      captured_at=SOURCES[sid]["captured_at"])
        for variant_id in {**section.get("features_by_variant", {}), **section.get("prices_by_variant", {})}:
            ids = variants[variant_id].setdefault("source_ids", [])
            if sid not in ids:
                ids.append(sid)

    index = {s["source_id"]: s for s in sources_doc["sources"]}
    for sid, source in sources.items():
        index[sid] = {**source, "raw_capture": REVIEWED, "title": source["edition"], "market": "VN", "language": "vi",
                      "status": "ARCHIVED_EVIDENCE", "source_type": "reviewed_official_extraction"}
    sources_doc["sources"] = list(index.values())

    summary = {"dry_run": args.dry_run, "reviewed_sections": len(SECTIONS), "rederived": len(REDERIVE),
               "removed_features": len(UNSOURCED_FEATURES), "removed_prices": len(UNSOURCED_PRICES),
               "unverified_colors": len(UNSOURCED_COLORS)}
    if args.dry_run:
        print(json.dumps(summary))
        return

    reviewed = DATA / REVIEWED
    reviewed.parent.mkdir(parents=True, exist_ok=True)
    reviewed.write_text(json.dumps({"sources": list(sources.values()), "sections": SECTIONS},
                                   ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for name, document in (("normalized/features.json", features_doc), ("normalized/prices.json", prices_doc),
                           ("normalized/colors.json", colors_doc), ("normalized/variants.json", variants_doc),
                           ("normalized/sources.json", sources_doc), ("processed/sources.json", sources_doc)):
        write(name, document)
    derive_features_from_specs.main()
    write("processed/prices.json", mirror(read("processed/prices.json"), read("normalized/prices.json"), "variant_id", "prices"))
    write("processed/colors.json", mirror(read("processed/colors.json"), read("normalized/colors.json"), "color_id", "colors"))
    CATALOG.write_text(json.dumps(build_catalog(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
