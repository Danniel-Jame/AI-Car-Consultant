# Web research and data enrichment report

**Research date:** 2026-10-03T13:06:28+07:00
**Scope:** VinFast Vietnam vehicle data and media, using official product pages, official shop/press pages, selected showroom pages and VnExpress reference.

## Deliverables

- Source records: **25** across official OEM/shop, dealer and independent reference pages.
- Technical fact candidates: **33**. Candidates preserve source, metric standard and edition notes; none were merged into normalized data.
- New direct image URL candidates: **8**; URL-deduplicated against normalized asset source URLs. Dimensions and hashes were not fetched. No image was downloaded.
- Conflict groups: **6**.
- Unresolved quality/coverage entries: **1855**, generated from the existing completeness registry plus normalized variants outside that registry and vehicles without a variant.

## Research findings

- The current official VF 8 thế hệ mới product page identifies a distinct 2026 generation and publishes 4701 × 1872 × 1670 mm, 170 kW, 330 Nm, 60.13 kWh usable battery and 480–500 km NEDC. Keep it separate from the prior-generation VF 8 specification set. ([VinFast VF 8 thế hệ mới](https://vinfastauto.com/vn_vi/dat-coc-xe-vf8-the-all-new-2026))
- The official VF 5 shop page exposes a current spec set including 37.23 kWh usable battery, 326.4 km NEDC, 33-minute 10–70% charge and six airbags; verify the normalized variant’s exact identity before filling gaps. ([VinFast VF 5](https://shop.vinfastauto.com/vn_vi/dat-coc-xe-dien-vf5.html))
- The official VF 7 spec page publishes S/Plus values in WLTP (375/431 km) and old lineup context; those values should not be silently mapped onto every current Eco/Plus roof/battery variant. ([VF 7 specifications](https://vinfastauto.com/vn_vi/thong-so-vf-7))
- The official VF 2 current product page says 30 kW and 210 km NEDC, while the existing showroom evidence contains 20 kW. Treat as stale-listing/edition conflict until source identity is settled.
- Minio Green has historic capacity/range revisions (14.7 kWh in the 2025 brochure, announced 15.2→18.5 kWh and 170→210 km in the July 2025 update) and current PDP capacity at 18.3 kWh. This likely mixes pack revision and capacity definitions; do not flatten.
- EC Van battery capacity appears as 18.23 kWh on the product page and 18.3 kWh on Shop. This may be rounding, but document/precision provenance remains unresolved.
- The official VF e34 technical page itself contains two curb-weight figures (1490 and 1536 kg), so it cannot safely resolve that field alone.
- Official VinFast sources describe Lạc Hồng 900 LX as a delivered special vehicle, and EB 6/school bus as a separate bus line. The vehicle catalog’s VinBus entry has no normalized variant; bus scope needs an explicit catalog decision before passenger-car enrichment. ([Lạc Hồng 900 LX handover](https://vinfastauto.com/vn_vi/vinfast-ban-giao-lo-xe-lac-hong-dua-don-nguyen-thu-quoc-te-tai-dai-le-ky-niem-80-nam-quoc-khanh), [EB 6 announcement](https://vinfastauto.com/vn_vi/vinfast-ra-mat-xe-buyt-dien-co-nho-va-xe-chuyen-cho-hoc-sinh))

## Media review

The new image candidates are official direct media URLs tied to official PDPs. They are metadata-only, not downloaded or visually approved. Although the normalized catalog already has a primary asset per vehicle, that does not prove the image is a good card/detail image or that it is correctly matched to the displayed model year/color. Keep `license_status` at `review_required`, compare crops/angles against the UI, then choose only after a visual review.

## Limits and follow-up

- This pass did not create local source captures, fetch image bytes/dimensions/hashes, verify dealer authorization, or contact OEM/dealers.
- Dealer websites in Đà Nẵng, Hà Nội, TP. Hồ Chí Minh, Cần Thơ, Hải Phòng and Khánh Hòa/Nha Trang were discovered; only a subset was used as specification evidence. Discovery does not certify authorization.
- Lạc Hồng 800S/900S and VF Wild do not have sufficiently complete exact-variant public specification evidence in this pass. VinBus has no normalized variant. These remain unresolved rather than guessed.
- No canonical file, catalog build, PostgreSQL database, or Docker container was modified by this research pass.

## Staged files

- `data/research/web_enrichment/facts_candidates.json`
- `data/research/web_enrichment/image_candidates.json`
- `data/research/web_enrichment/source_registry.json`
- `data/research/web_enrichment/conflicts.json`
- `data/research/web_enrichment/unresolved.json`
- `docs/web-enrichment-report.md`
