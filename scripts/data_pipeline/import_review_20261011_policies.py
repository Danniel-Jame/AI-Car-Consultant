"""Add warranty groups from archived official captures.

The September warranty page (raw/vinfast/general/warranty.html) lists more model
groups than the older reviewed excerpt behind the first two policy rows; those
rows are kept and the additional groups are appended with their own source id.
Every value is fail-closed against an exact excerpt of the archived original.
"""

import argparse
import json
from pathlib import Path

from scripts.data_pipeline.import_reviewed_refresh import check_excerpt, merge_candidates

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
CAPTURED = "2026-09-27T04:30:38.840621+00:00"

SOURCES = {
    "src_review_20261011_warranty_page": {
        "source_id": "src_review_20261011_warranty_page", "url": "https://vinfastauto.com/vn_vi/chinh-sach-bao-hanh-oto",
        "edition": "VinFast car warranty policy page, standard and commercial use groups (archived 2026-09-27)",
        "original_capture": "raw/vinfast/general/warranty.html",
        "sha256": "2e5da4fa1117c5d364c7c070eb43d8b236d09b0adc649980aa06dd2d948b9ec7", "captured_at": CAPTURED},
    "src_review_20261011_vf2_pdp_warranty": {
        "source_id": "src_review_20261011_vf2_pdp_warranty", "url": "https://stg-cms-v2.vinfastauto.com/vn_vi/car-pdp-v2/vf2",
        "edition": "VF 2 VinFast CMS product page warranty badge (archived 2026-10-08); battery term not stated",
        "original_capture": "raw/vinfast/detail_20261008/exterior/vf2.html",
        "sha256": "c0d9942caa937db6fc71dea8165bbd0a39d7f236eff67bca4c3a236ccdb20e9e", "captured_at": "2026-10-08T00:00:00+00:00"},
    "src_review_20261011_price_policy": {
        "source_id": "src_review_20261011_price_policy",
        "url": "https://static-cms-prod.vinfastauto.com/20260919_thong-bao-chinh-sach-gia-ban-cac-dong-xe-vinfast-thang-09.2026.pdf",
        "edition": "VinFast price and option policy effective 2026-09-19; section E compares VF 7 Plus Tiêu chuẩn 3 (AWD) with Tiêu chuẩn 2 (FWD)",
        "original_capture": "raw/vinfast/general/price_policy.pdf",
        "sha256": "637b4ea23faad334a0076398a74f4fa99d2b3b976cab5912a1858013fc0bc774", "captured_at": "2026-09-27T04:30:35.338421+00:00"},
}

W = "src_review_20261011_warranty_page"
# (vehicle_ids, usage, vehicle term, battery term, [excerpts proving both terms])
POLICIES = [
    (["vfe34", "minio_green", "nerio_green", "herio_green", "vf_mpv7", "limo_green"], "personal", W,
     (7, 160000), (8, 160000),
     ["VF 3, VF 5, VF 6, VF 7, VF e34, VF Minio Green, VF Nerio Green, VF Herio Green, VF MPV7, VF Limo Green, VF 8 The All New 7 năm hoặc 160.000 km",
      "VF 3, VF 5, VF 6, VF 7, VF Minio Green, VF Herio Green, VF MPV7, VF e34, VF Nerio Green, VF Limo Green, VF 8 The All New: 8 năm hoặc 160.000 km"]),
    (["lac_hong_900lx"], "personal", W, (10, 200000), (10, 200000),
     ["Fadil, Lux A 2.0, Lux SA 2.0, President, VF 8, VF 9, Lạc Hồng 900LX 10 năm hoặc 200.000 km",
      "VF 8, VF 9, Lạc Hồng 900 LX: 10 năm hoặc 200.000 km"]),
    (["ecvan"], "personal", W, (5, 130000), (7, 160000),
     ["VF EC Van 5 năm hoặc 130.000 km", "VF EC Van: 7 năm hoặc 160.000 km"]),
    (["vf3", "vf7", "vf8", "vf9", "vf8_all_new"], "commercial", W, (3, 100000), (3, 100000),
     ["VF 3, VF 7, VF 8, VF 9, VF 8 The All New 3 năm hoặc 100.000 km",
      "VF 3, VF 7, VF 8, VF 9, VF 8 The All New: 3 năm hoặc 100.000 km tùy điều kiện nào đến trước"]),
    (["vf2"], "personal", "src_review_20261011_vf2_pdp_warranty", (7, 160000), None,
     ["7 năm hoặc 160.000km (Tuỳ điều kiện nào đến trước) Bảo hành"]),
]

# The VF 7 Plus drivetrain from this source is imported through reviewed_brochure_gaps.json so the
# snapshot validator can re-check it; no fact rows are written here.
FACTS = []


def term(value):
    return {"years": value[0], "km": value[1]} if value else {"years": None, "km": None}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    for vehicle_ids, usage, source_id, vehicle, battery, excerpts in POLICIES:
        for excerpt in excerpts:
            check_excerpt(SOURCES[source_id], {"excerpt": excerpt}, DATA)
    for source_id, page, excerpt, _ in FACTS:
        check_excerpt(SOURCES[source_id], {"excerpt": excerpt, "page": page}, DATA)

    warranties = json.loads((DATA / "normalized/warranties.json").read_text(encoding="utf-8"))
    taken = {(v, p["usage_type"]) for p in warranties["warranties"] for v in p["vehicle_ids"]}
    added = 0
    for vehicle_ids, usage, source_id, vehicle, battery, excerpts in POLICIES:
        if any((v, usage) in taken for v in vehicle_ids):
            continue
        source = SOURCES[source_id]
        row = {"vehicle_ids": vehicle_ids, "vehicle_warranty": term(vehicle), "battery_warranty": term(battery),
               "usage_type": usage, "source_id": source_id,
               "source_locator": {"original": source["original_capture"], "excerpts": excerpts},
               "verification_status": "VERIFIED", "captured_at": source["captured_at"], "effective_from": None,
               "variant_applicability": [], "source_context": source["edition"]}
        if battery is None:
            row["verification_by_field"] = {"vehicle_warranty": "VERIFIED", "battery_warranty": "MISSING_SOURCE"}
        warranties["warranties"].append(row)
        added += 1
    if W not in warranties["source_ids"]:
        warranties["source_ids"].append(W)

    variants = {v["variant_id"]: v for v in json.loads((DATA / "normalized/variants.json").read_text(encoding="utf-8"))["variants"]}
    facts_doc = json.loads((DATA / "normalized/facts.json").read_text(encoding="utf-8"))
    candidates = []
    for source_id, page, excerpt, by_variant in FACTS:
        source = SOURCES[source_id]
        for variant_id, values in by_variant.items():
            for field, value in values.items():
                candidates.append({
                    "fact_id": f"{variant_id}_{field}", "vehicle_id": variants[variant_id]["vehicle_id"], "variant_id": variant_id,
                    "field": field, "value": value, "unit": None, "verification_status": "VERIFIED", "origin": "CRAWLED_OFFICIAL",
                    "source_id": source_id, "source_locator": {"original": source["original_capture"], "page": page, "excerpt": excerpt},
                    "source_context": source["edition"], "retrieved_at": source["captured_at"], "captured_at": source["captured_at"],
                    "effective_from": None, "variant_applicability": [variant_id], "measurement_standard": None})
    before = len(facts_doc["facts"])
    merge_candidates(facts_doc["facts"], candidates)

    sources_doc = json.loads((DATA / "normalized/sources.json").read_text(encoding="utf-8"))
    index = {s["source_id"]: s for s in sources_doc["sources"]}
    for source in SOURCES.values():
        index[source["source_id"]] = {**source, "title": source["edition"], "raw_capture": source["original_capture"],
                                      "market": "VN", "language": "vi", "status": "ARCHIVED_EVIDENCE",
                                      "source_type": "reviewed_official_extraction"}
    sources_doc["sources"] = list(index.values())
    if not args.dry_run:
        for name, document in [("normalized/warranties.json", warranties), ("processed/warranties.json", warranties),
                               ("normalized/facts.json", facts_doc), ("normalized/sources.json", sources_doc),
                               ("processed/sources.json", sources_doc)]:
            (DATA / name).write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"dry_run": args.dry_run, "warranty_rows_added": added, "new_facts": len(facts_doc["facts"]) - before}))


if __name__ == "__main__":
    main()
