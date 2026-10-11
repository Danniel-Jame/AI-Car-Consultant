"""Maintenance schedules, VF 3 brochure table and refreshed warranty knowledge.

Sources were archived on 2026-10-11 with the owner's approval:
- the VinFast car maintenance page (HTML) and the schedule images it embeds per model tab;
- the VF 3 brochure, whose spec table is an image (page 9); its transcription lives in
  reviewed_visual_gaps.json so the snapshot validator can re-check each value.

Text evidence is checked against the archived HTML. Image evidence cannot be text-matched, so
it is pinned by SHA-256 and recorded as a visual transcription (origin REVIEWED_OFFICIAL_IMAGE).
Each model tab is bound to its schedule by the tab's data-vehicle attribute in the HTML.
"""

import argparse
import hashlib
import html as html_lib
import json
import re
from pathlib import Path

from scripts.data_pipeline.import_reviewed_refresh import check_excerpt, compact, merge_candidates

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
BASE = "raw/vinfast/review_20261011/"
PAGE = BASE + "maintenance/dich-vu-bao-duong-oto.html"
PAGE_SHA = "8fb529cb54e791851f637210546ee8fdeed2130c48411de320fc73d0c411e3a8"
PAGE_URL = "https://vinfastauto.com/vn_vi/dich-vu-bao-duong-oto"
CAPTURED = "2026-10-11T10:00:00+00:00"
SOURCE_ID = "src_review_20261011_maintenance_page"

# Tab label on the page -> (catalog vehicle, schedule image or None when the tab is HTML text)
TABS = {
    "VF 3": ("vf3", "lich-bao-duong-vf3-ec-van.PNG"),
    "VF e34": ("vfe34", None),
    "VF 5": ("vf5", "lich-bao-duong-vf5_2.PNG"),
    "VF 6": ("vf6", "lich-bao-duong-vf6-7-8-e34.PNG"),
    "VF 7": ("vf7", "lich-bao-duong-vf6-7-8-e34_1.PNG"),
    "VF 8": ("vf8", "lich-bao-duong-vf6-7-8-e34_2.PNG"),
    "VF 9": ("vf9", "lich-bao-duong-vf9.PNG"),
    "VF MPV 7": ("vf_mpv7", None),
    "Lạc Hồng 900 LX": ("lac_hong_900lx", None),
    "Minio Green": ("minio_green", "lich-bao-duong-minio-green.PNG"),
    "Herio Green": ("herio_green", None),
    "Nerio Green": ("nerio_green", "lich-bao-duong-vf6-7-8-e34_0.PNG"),
    "EC VAN": ("ecvan", "lich-bao-duong-vf3-ec-van_0.PNG"),
    "Limo Green": ("limo_green", "lich-bao-duong-limo-green.PNG"),
}
IMAGE_SHA = {
    "lich-bao-duong-vf3-ec-van.PNG": "ab49002516a51d87c0413240d62526e0858daa6b2cb9bb8786714df36bcaf136",
    "lich-bao-duong-vf3-ec-van_0.PNG": "ab49002516a51d87c0413240d62526e0858daa6b2cb9bb8786714df36bcaf136",
    "lich-bao-duong-vf5_2.PNG": "0b1e6a9f5d1f63f407d33218de2cf8fa444b030cb3dc829937071d5880b68822",
    "lich-bao-duong-vf6-7-8-e34.PNG": "bac53d20d21c50b198de2cf901cbfdbff9d114fabc2454f1fa09e6e218b09c2e",
    "lich-bao-duong-vf6-7-8-e34_0.PNG": "bac53d20d21c50b198de2cf901cbfdbff9d114fabc2454f1fa09e6e218b09c2e",
    "lich-bao-duong-vf6-7-8-e34_1.PNG": "bac53d20d21c50b198de2cf901cbfdbff9d114fabc2454f1fa09e6e218b09c2e",
    "lich-bao-duong-vf6-7-8-e34_2.PNG": "bac53d20d21c50b198de2cf901cbfdbff9d114fabc2454f1fa09e6e218b09c2e",
    "lich-bao-duong-vf9.PNG": "77d5bca5019143b6ca2da16a3199b72b51e6f63914cf7e31f475168e0f6d1726",
    "lich-bao-duong-minio-green.PNG": "1fd8b389cfe90f3767f70d8ca969b6254126c93e04e9c060094b8a10f7aecad2",
    "lich-bao-duong-limo-green.PNG": "0c432d79b5a681439d8ae5a331c106094ceba6d0b690752f5bfab2d13669d0ef",
}
TEXT_EXCERPT = "Km 15,000 30,000 45,000 60,000 75,000 90,000 105,000 120,000 135,000 150,000 Năm 1 2 3 4 5 6 7 8 9 10"
IMAGE_TRANSCRIPTION = ("Header row: Km 15,000 / 30,000 / ... / 150,000 and Năm 1 ... 10; footer: "
                       "Lặp lại chu kỳ bảo dưỡng mỗi 10 năm hoặc 150.000 km tùy điều kiện nào đến trước.")

VISUAL = BASE + "reviewed_visual_gaps.json"


def sha(path):
    return hashlib.sha256((DATA / path).read_bytes()).hexdigest()


def tab_blocks(html):
    """Map each data-vehicle tab of the schedule popup to its raw HTML block."""
    marks = [(m.start(), m.group(1)) for m in re.finditer(r'class="dvhm-maintenance-content"[^>]*data-vehicle="([^"]+)"', html)]
    if not marks:
        marks = [(m.start(), m.group(1)) for m in re.finditer(r'data-vehicle="([^"]+)"', html)]
    return {label: html[start:(marks[i + 1][0] if i + 1 < len(marks) else len(html))] for i, (start, label) in enumerate(marks)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    if sha(PAGE) != PAGE_SHA:
        raise ValueError("Maintenance page capture changed")
    html = (DATA / PAGE).read_text(encoding="utf-8")
    blocks = tab_blocks(html)
    schedules = []
    for label, (vehicle_id, image) in TABS.items():
        block = blocks.get(label)
        if block is None:
            raise ValueError(f"Tab missing from capture: {label}")
        locator = {"original": PAGE, "tab": label}
        if image:
            if image not in block:
                raise ValueError(f"{label} tab does not embed {image}")
            if sha(BASE + "maintenance/" + image) != IMAGE_SHA[image]:
                raise ValueError(f"Schedule image changed: {image}")
            locator.update(image=BASE + "maintenance/" + image, image_sha256=IMAGE_SHA[image],
                           visual_transcription=IMAGE_TRANSCRIPTION)
            origin = "REVIEWED_OFFICIAL_IMAGE"
        else:
            text = compact(html_lib.unescape(re.sub(r"<[^>]+>", " ", block)).replace(" ", " "))
            for excerpt in (TEXT_EXCERPT, "10 năm hoặc 150.000 km"):
                if excerpt not in text:
                    raise ValueError(f"{label}: excerpt missing: {excerpt}")
            locator["excerpt"] = TEXT_EXCERPT
            origin = "CRAWLED_OFFICIAL"
        context = "Official maintenance schedule tab on vinfastauto.com"
        if label == "VF MPV 7":
            context += "; the tab is titled 'Lịch bảo dưỡng xe Limo Green/ VF Limo' (shared platform)"
        schedules.append({"schedule_id": f"maintenance_{vehicle_id}_20261011", "vehicle_ids": [vehicle_id],
                          "interval_km": 15000, "interval_months": 12, "cycle_repeat_km": 150000, "cycle_repeat_years": 10,
                          "source_id": SOURCE_ID, "source_locator": locator, "origin": origin,
                          "verification_status": "VERIFIED", "captured_at": CAPTURED, "source_context": context})

    # Image-only documents: pinned by hash, transcribed in a reviewed capture the validator re-reads.
    visual = json.loads((DATA / VISUAL).read_text(encoding="utf-8"))
    visual_sources = {v["source_id"]: v for v in visual["sources"]}
    for source in visual_sources.values():
        if sha(source["original_capture"]) != source["sha256"]:
            raise ValueError(f"Visual source changed: {source['original_capture']}")
    variants = {v["variant_id"]: v for v in json.loads((DATA / "normalized/variants.json").read_text(encoding="utf-8"))["variants"]}
    from scripts.data_pipeline.field_registry import FIELD_UNITS
    candidates = []
    for section in visual["sections"]:
        source = visual_sources[section["source_id"]]
        for variant_id, values in section["facts_by_variant"].items():
            for field, value in values.items():
                candidates.append({
                    "fact_id": f"{variant_id}_{field}", "vehicle_id": variants[variant_id]["vehicle_id"], "variant_id": variant_id,
                    "field": field, "value": value, "unit": FIELD_UNITS[field], "verification_status": "VERIFIED",
                    "origin": "CRAWLED_OFFICIAL", "source_id": source["source_id"],
                    "source_locator": {"capture": VISUAL, "section": section["locator"], "original": source["original_capture"],
                                       "page": section["page"], "visual_transcription": True},
                    "source_context": source["edition"], "retrieved_at": source["captured_at"], "captured_at": source["captured_at"],
                    "effective_from": None, "variant_applicability": [variant_id], "measurement_standard": None})
    facts_doc = json.loads((DATA / "normalized/facts.json").read_text(encoding="utf-8"))
    before = len(facts_doc["facts"])
    merge_candidates(facts_doc["facts"], candidates)

    sources_doc = json.loads((DATA / "normalized/sources.json").read_text(encoding="utf-8"))
    index = {s["source_id"]: s for s in sources_doc["sources"]}
    for row in [
        {"source_id": SOURCE_ID, "url": PAGE_URL, "title": "Dịch vụ bảo dưỡng ô tô VinFast — lịch trình & hạng mục bảo dưỡng",
         "original_capture": PAGE, "raw_capture": PAGE, "sha256": PAGE_SHA},
    ] + [{"source_id": v["source_id"], "url": v["url"], "title": v["edition"], "original_capture": v["original_capture"],
           "raw_capture": VISUAL, "sha256": v["sha256"]} for v in visual_sources.values()]:
        index[row["source_id"]] = {**row, "captured_at": CAPTURED, "market": "VN", "language": "vi",
                                   "status": "ARCHIVED_EVIDENCE", "source_type": "reviewed_official_extraction"}
    sources_doc["sources"] = list(index.values())

    # Knowledge: one maintenance chunk plus a complete warranty pair replacing the superseded excerpt.
    documents = json.loads((DATA / "knowledge/documents.json").read_text(encoding="utf-8"))
    chunks = json.loads((DATA / "knowledge/chunks.json").read_text(encoding="utf-8"))
    warranty_html = (DATA / "raw/vinfast/general/warranty.html").read_text(encoding="utf-8")
    warranty_source = {"original_capture": "raw/vinfast/general/warranty.html",
                       "sha256": "2e5da4fa1117c5d364c7c070eb43d8b236d09b0adc649980aa06dd2d948b9ec7"}
    car = ("Xe dùng tiêu chuẩn: VF 8, VF 9, Lạc Hồng 900LX bảo hành 10 năm hoặc 200.000 km; VF 3, VF 5, VF 6, VF 7, VF e34, "
           "Minio Green, Nerio Green, Herio Green, VF MPV 7, Limo Green, VF 8 The All New bảo hành 7 năm hoặc 160.000 km; "
           "EC Van bảo hành 5 năm hoặc 130.000 km. Xe từng dùng cho dịch vụ thương mại (VF 3, VF 7, VF 8, VF 9, VF 8 The All New): "
           "3 năm hoặc 100.000 km. Áp dụng mốc đến trước.")
    battery = ("Pin cao áp mua theo xe mới, sử dụng tiêu chuẩn: VF 8, VF 9, Lạc Hồng 900 LX bảo hành 10 năm hoặc 200.000 km; "
               "VF 3, VF 5, VF 6, VF 7, Minio Green, Herio Green, VF MPV 7, VF e34, Nerio Green, Limo Green, VF 8 The All New "
               "bảo hành 8 năm hoặc 160.000 km; EC Van 7 năm hoặc 160.000 km. Xe dịch vụ thương mại (VF 3, VF 7, VF 8, VF 9, "
               "VF 8 The All New): 3 năm hoặc 100.000 km. Áp dụng mốc đến trước.")
    for excerpt in ("Lạc Hồng 900LX 10 năm hoặc 200.000 km", "VF EC Van 5 năm hoặc 130.000 km", "VF EC Van: 7 năm hoặc 160.000 km"):
        check_excerpt(warranty_source, {"excerpt": excerpt}, DATA)
    del warranty_html
    maintenance_text = ("Lịch bảo dưỡng định kỳ ô tô điện VinFast (VF 3, VF e34, VF 5, VF 6, VF 7, VF 8, VF 9, VF MPV 7, Lạc Hồng 900 LX, "
                        "Minio Green, Herio Green, Nerio Green, EC Van, Limo Green): mỗi 15.000 km hoặc 1 năm, tùy điều kiện nào đến trước; "
                        "lọc gió điều hòa thay mỗi kỳ, dầu phanh thay sau mỗi 2 năm; lặp lại chu kỳ sau 10 năm hoặc 150.000 km. "
                        "Hạng mục chi tiết khác nhau theo từng dòng xe; đặt lịch tại xưởng dịch vụ VinFast.")
    new_docs = [
        {"document_id": "vinfast-warranty-car-2026-09-27", "title": "Chính sách bảo hành ô tô VinFast — các nhóm dòng xe",
         "source_id": "src_review_20261011_warranty_page", "source_url": "https://vinfastauto.com/vn_vi/chinh-sach-bao-hanh-oto",
         "captured_at": "2026-09-27", "raw_capture": "data/raw/vinfast/general/warranty.html", "status": "ACTIVE"},
        {"document_id": "vinfast-maintenance-car-2026-10-11", "title": "Dịch vụ bảo dưỡng ô tô VinFast — lịch trình bảo dưỡng",
         "source_id": SOURCE_ID, "source_url": PAGE_URL, "captured_at": "2026-10-11",
         "raw_capture": "data/" + PAGE, "status": "ACTIVE"},
    ]
    all_vehicles = sorted({v for _, (v, _) in TABS.items()} | {"vf8_all_new"})
    new_chunks = [
        {"chunk_id": "warranty-standard-car-2026-09-27", "document_id": "vinfast-warranty-car-2026-09-27", "topic": "warranty",
         "section": "Thời hạn bảo hành Ô tô", "vehicle_ids": all_vehicles, "content": car,
         "source_id": "src_review_20261011_warranty_page", "source_url": "https://vinfastauto.com/vn_vi/chinh-sach-bao-hanh-oto", "status": "ACTIVE"},
        {"chunk_id": "warranty-standard-battery-2026-09-27", "document_id": "vinfast-warranty-car-2026-09-27", "topic": "warranty_battery",
         "section": "Phụ tùng xe mới bảo hành giới hạn > Pin cao áp", "vehicle_ids": all_vehicles, "content": battery,
         "source_id": "src_review_20261011_warranty_page", "source_url": "https://vinfastauto.com/vn_vi/chinh-sach-bao-hanh-oto", "status": "ACTIVE"},
        {"chunk_id": "maintenance-schedule-car-2026-10-11", "document_id": "vinfast-maintenance-car-2026-10-11", "topic": "maintenance",
         "section": "Lịch trình & Hạng mục bảo dưỡng", "vehicle_ids": sorted(v for _, (v, _) in TABS.items()), "content": maintenance_text,
         "source_id": SOURCE_ID, "source_url": PAGE_URL, "status": "ACTIVE"},
    ]
    # Superseded warranty chunks would compete for the same topic lookup; keep their document as history.
    superseded = {"warranty-standard-car-2026-09-26", "warranty-standard-battery-2026-09-26"}
    chunks["chunks"] = [c for c in chunks["chunks"] if c["chunk_id"] not in superseded and
                        c["chunk_id"] not in {n["chunk_id"] for n in new_chunks}] + new_chunks
    documents["documents"] = [d for d in documents["documents"] if d["document_id"] not in {n["document_id"] for n in new_docs}] + new_docs

    maintenance = {"schema_version": "1.0", "schedules": schedules}
    if not args.dry_run:
        for name, document in [("normalized/maintenance.json", maintenance), ("normalized/facts.json", facts_doc),
                               ("normalized/sources.json", sources_doc), ("processed/sources.json", sources_doc),
                               ("knowledge/documents.json", documents), ("knowledge/chunks.json", chunks)]:
            (DATA / name).write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"dry_run": args.dry_run, "schedules": len(schedules), "new_facts": len(facts_doc["facts"]) - before,
                      "chunks": len(chunks["chunks"])}))


if __name__ == "__main__":
    main()
