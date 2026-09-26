# Data Pipeline Documentation

## Overview
The VinFast data pipeline acquires, normalizes, and validates automotive data from official VinFast sources for the P-088 AI Sales Platform.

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
Runs all stages.
```bash
python -m scripts.data_pipeline.run_pipeline --all
```

## Data Flow
```
Official VinFast Sources (HTTP 403 — requires browser or manual)
        ↓
Web Search Cross-Reference (current method)
        ↓
data/sources/ (registry + TODO)
        ↓
data/raw/vinfast/<vehicle_id>/ (raw HTML/PDF when accessible)
        ↓
data/processed/ (normalized JSON)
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
