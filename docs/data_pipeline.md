# Data Pipeline Documentation

## Overview
The pipeline validates repository data and builds a serving catalog. It also
retains reviewed official extracts, archived source-page captures, image
manifests, and public dealer/showroom product-page captures. Some official HTML
pages block direct automated requests, but public static image assets may be
available. Reference values remain `UNVERIFIED` until they have an exact
applicable source locator.

## Pipeline Stages

### 1. Source Discovery
Discovers official VinFast sources for each vehicle in the Vietnam market.
```bash
python -m scripts.data_pipeline.run_pipeline --discover
```

### 2. Data Validation
Validates all processed data files for completeness and consistency.
```bash
python -m scripts.data_pipeline.run_pipeline --validate
```

### 3. Quality Report
Generates per-vehicle quality metrics.
```bash
python -m scripts.data_pipeline.run_pipeline --quality-report
```

### 4. Full Pipeline
Validates references, builds the serving catalog, writes quality and evidence
audits. It does not crawl the web.
```bash
python -m scripts.data_pipeline.run_pipeline --all
```

To reconcile the reviewed raw extracts and remove unsupported provenance
labels after importing new reference data:

```bash
python -m scripts.data_pipeline.reconcile_vf6_faq
python -m scripts.data_pipeline.reconcile_warranty
python -m scripts.data_pipeline.reconcile_official_2026
python -m scripts.data_pipeline.reconcile_unverified
python -m scripts.data_pipeline.run_pipeline --all
```

Review `data/quality/dataset_readiness.json` and `data/quality/data_gap_report.json`.
`status: PARTIAL` means the catalog is structurally usable but its factual
coverage is insufficient for production claims. A zero-error audit is not a
claim that missing facts, prices or features have been verified.

## Data Flow
```
Official VinFast pages and public dealer/showroom pages (capture by source allowlist)
        ↓
Reviewed official page/PDF extraction
        ↓
data/sources/ (registry + TODO)
        ↓
data/raw/vinfast/<vehicle_id>/ (reviewed extracts; original HTML/PDF when accessible)
        ↓
data/normalized/ (canonical facts and provenance)
        ↓
data/processed/ (supplementary structured reference data)
        ↓
data/catalog/catalog_normalized.json (serving snapshot)
        ↓
data/quality/ (reports)
        ↓
Database (via scripts/load_catalog.py)
```

## Source Priority
1. **P0**: Official VinFast pages (vinfastauto.com, shop.vinfastauto.com)
2. **P1**: Official brochure PDFs
3. **P2**: Official FAQ pages
4. **P3**: Dealer/showroom product pages (image references; specs need exact-trim review)
5. **P4**: External datasets (marked unverified)

## Dealer showroom image refresh

Capture and normalize public product pages on `vinfast.danang.vn` and
`vinfastauto-danang.vn` with:

```bash
python -m scripts.data_pipeline.crawl_dealer_showroom_media
python -m scripts.data_pipeline.normalize_dealer_showroom
python -m scripts.data_pipeline.capture_official_reference_heroes
python -m scripts.data_pipeline.build_serving_catalog
python -m scripts.data_pipeline.validate_showroom
```

Raw HTML, gallery images, and spec tables are stored under
`data/raw/vinfast/showrooms/`. Dealer spec tables are retained in
`data/quality/showroom_spec_evidence.json` for review and are not promoted over
official scalar facts: showroom pages may combine trims or disagree with
manufacturer values. Image records retain their source URL and
`review_required` license status; review that status before external
publication.

## Conflict Handling
If two sources disagree, both are recorded. Resolution prefers newest official source.

## Data Refresh
- **Prices**: Verify before each demo / daily during pilot
- **Specs**: On source change / before each release
- **Warranty/Charging**: Monthly
