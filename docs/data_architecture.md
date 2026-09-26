# Data Architecture

The VinFast Dataset for P-088 is structured conceptually into three layers to ensure provenance, immutability, and Agent usability.

## 1. RAW Layer (`data/raw/vinfast/`)
Contains downloaded artifacts: HTML, PDF, JSON, Image Metadata.
- Raw content must **never** be manually rewritten.
- Stores `source_id`, `url`, `retrieved_at`, `sha256`, and market applicability.

## 2. NORMALIZED Layer (`data/normalized/`)
The canonical source of truth for all Agent reasoning and application features.
- Contains normalized JSON schemas: `vehicles.json`, `variants.json`, `facts.json`, `features.json`, `parts.json`, `part_feature_map.json`, `colors.json`, `prices.json`, `warranties.json`, `sources.json`.
- Null semantics: `null` strictly means UNKNOWN or MISSING. Missing values are never filled using LLM guesses or international models.
- CURRENT vs LEGACY generations are explicitly separated. `vf8` is legacy (2025 generation), `vf8_all_new` is the current 2026 generation.

## 3. SERVING Layer
Application and database representation (PostgreSQL, Catalog API, Agent tools, RAG).
- Generated exclusively from Validated Normalized Data.
- Legacy `catalog_seed.json` is treated as GENERATED OUTPUT or LEGACY, never as a primary source of truth.
