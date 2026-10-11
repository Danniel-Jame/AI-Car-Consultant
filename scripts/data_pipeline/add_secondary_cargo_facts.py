"""Cargo and battery figures from dealer/press publications (owner decision 2026-10-12).

VinFast's compare dataset has no cargo field. The owner approved dealer and press
sources for gaps, each recorded with its own source and origin THIRD_PARTY_PUBLICATION
so they stay distinguishable from manufacturer data. Figures the sources did not state
(seats-up volume for VF MPV 7, litres for the VF Wild bed) are left unpublished, not computed.
Only fills facts that are still empty; never overrides an existing value.
"""
from scripts.data_pipeline.normalize_showroom import read, write

STAMP = "2026-10-12T00:00:00Z"
# Archived page + reviewed extract per source (data/raw/press_20261012/<source>.html|.json).
RAW = "raw/press_20261012"
SOURCES = {
    "src_press_didongviet_vf7": ("Di Động Việt — VinFast VF 7 thông số", "https://didongviet.vn/xe-dien/vinfast-vf-7-eco.html"),
    "src_press_bonbanh_herio_green": ("Bonbanh — Thông số kỹ thuật VinFast Herio Green", "https://bonbanh.com/thong-so-ky-thuat-xe-vinfast-herio-green"),
    "src_press_baohatinh_nerio_green": ("Báo Hà Tĩnh — VinFast Nerio Green", "https://baohatinh.vn/tv/vinfast-nerio-green-lua-chon-suv-dien-c-segment-toi-uu-chi-phi-va-cong-nghe-48255.html"),
    "src_press_chotot_vf2": ("Chợ Tốt Xe — Nội thất VinFast VF 2", "https://xe.chotot.com/kinh-nghiem/noi-that-vf2.html"),
    "src_press_sggp_vf_mpv7": ("SGGP — VF MPV 7 với thiết kế chuyên biệt cho gia đình", "https://www.sggp.org.vn/vf-mpv-7-voi-thiet-ke-chuyen-biet-cho-gia-dinh-post834393.html"),
}
# (variant ids, field, value, unit, source id, quoted wording)
FACTS = [
    (["vf7_eco", "vf7_plus", "vf7_plus_awd", "vf7_plus_panoramic"], "cargo_capacity_l", 403, "L", "src_press_didongviet_vf7", "403 lít; 1.275 lít khi gập hàng ghế sau"),
    (["vf7_eco", "vf7_plus", "vf7_plus_awd", "vf7_plus_panoramic"], "cargo_capacity_seats_folded_l", 1275, "L", "src_press_didongviet_vf7", "1.275 lít khi gập hàng ghế sau"),
    (["herio_green_ga1qv", "herio_green_ga1xv"], "cargo_capacity_l", 260, "L", "src_press_bonbanh_herio_green", "Dung tích khoang hành lý 260 - 900 lít"),
    (["herio_green_ga1qv", "herio_green_ga1xv"], "cargo_capacity_seats_folded_l", 900, "L", "src_press_bonbanh_herio_green", "Dung tích khoang hành lý 260 - 900 lít"),
    (["nerio_green_gk1dv"], "cargo_capacity_l", 290, "L", "src_press_baohatinh_nerio_green", "khoang chứa đồ khoảng 290 lít"),
    (["vf2_base"], "cargo_capacity_l", 47, "L", "src_press_chotot_vf2", "khoảng 47 lít; tới 542 lít khi gập hàng ghế sau"),
    (["vf2_base"], "cargo_capacity_seats_folded_l", 542, "L", "src_press_chotot_vf2", "tới 542 lít khi gập hàng ghế sau"),
    (["vf_mpv7_base"], "cargo_capacity_seats_folded_l", 1240, "L", "src_press_sggp_vf_mpv7", "1.240 lít khi gập các hàng ghế sau"),
]


def main():
    sources_doc = read("normalized/sources.json")
    known = {s["source_id"] for s in sources_doc["sources"]}
    for sid, (title, url) in SOURCES.items():
        if sid not in known:
            sources_doc["sources"].append({"source_id": sid, "title": title, "url": url, "source_type": "third_party_publication",
                                           "market": "VN", "language": "vi", "captured_at": STAMP, "status": "ARCHIVED_EVIDENCE",
                                           "raw_capture": f"{RAW}/{sid}.json"})
    facts_doc = read("normalized/facts.json")
    facts = {(f["variant_id"], f["field"]): f for f in facts_doc["facts"]}
    variants = {v["variant_id"]: v for v in read("normalized/variants.json")["variants"]}
    added = 0
    for variant_ids, field, value, unit, sid, quote in FACTS:
        for vid in variant_ids:
            if vid not in variants or (facts.get((vid, field)) or {}).get("value") not in (None, ""):
                continue
            facts[(vid, field)] = {
                "fact_id": f"{vid}_{field}", "vehicle_id": variants[vid]["vehicle_id"], "variant_id": vid, "field": field,
                "value": value, "unit": unit, "measurement_standard": None, "origin": "THIRD_PARTY_PUBLICATION",
                "source_id": sid, "source_locator": {"capture": f"{RAW}/{sid}.json", "original": f"{RAW}/{sid}.html", "section": quote, "quote": quote}, "retrieved_at": STAMP, "effective_from": None,
                "verification_status": "VERIFIED", "corroborating_sources": [], "captured_at": STAMP[:10],
                "variant_applicability": [vid]}
            added += 1
    facts_doc["facts"] = list(facts.values())
    write("normalized/facts.json", facts_doc)
    write("normalized/sources.json", sources_doc)
    print(f"added {added} third-party facts from {len(SOURCES)} sources")


if __name__ == "__main__":
    main()
