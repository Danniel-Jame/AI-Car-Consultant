# Data Pipeline Documentation

## Overview
The pipeline validates repository data and builds a serving catalog. It does
not currently acquire complete live data: `data/raw/vinfast` contains seventeen
reviewed text extracts and seven images, while official product pages have
blocked automated requests. The text extracts are transcriptions of official
pages/PDFs, not archived original files. Reference values remain
`UNVERIFIED` until they have an exact applicable source locator.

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
Official VinFast Sources (direct automated download returned HTTP 403)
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
4. **P3**: External datasets (marked unverified)

## Conflict Handling
If two sources disagree, both are recorded. Resolution prefers newest official source.

## Data Refresh
- **Prices**: Verify before each demo / daily during pilot
- **Specs**: On source change / before each release
- **Warranty/Charging**: Monthly
