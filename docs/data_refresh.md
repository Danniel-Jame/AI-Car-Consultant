# Data Refresh

Procedures for refreshing and updating the VinFast dataset without regressions.

## Data Refresh Flow
1. Run pipeline crawler to fetch raw sources into `data/raw/vinfast`.
2. Execute data parser to pull new structured information.
3. Pass extracted JSON through the normalization script `scratch/normalize_data.py`.
4. The output must pass all referential integrity automated tests.
5. Prices are explicitly versioned (`price_id` with `effective_from`). Previous prices are preserved chronologically rather than overwritten.

## Stale Data Detection
Data staleness is governed by policies checking `retrieved_at`, `verified_at`, and source active status. Stale sources are logged in `data/quality/stale_sources.json`.
Stale data is NOT automatically deleted unless it directly conflicts with a prioritized newer source.

## Knowledge Base (RAG)
RAG documents must exclusively represent verified textual source material. Do not synthetically generate or extrapolate unstructured passages. RAG documents reside in `data/knowledge/documents.json`.
