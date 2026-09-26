# Data Pipeline Architecture Note — P-088

> Created: 2026-09-26  
> Purpose: Plan the VinFast data acquisition pipeline before implementation

## A. What Already Exists

### Data Layer
- `data/catalog/catalog_seed.json` — 6 vehicles (VF3-VF9 + VF8 All New), 13 variants, with prices, range, battery, basic features, source provenance
- `data/catalog/vehicles.json` — Demo "Xe X" catalog with different ID scheme
- `data/catalog/id_mapping.json` — Mapping between `catalog_seed.json` IDs and demo IDs
- `src/data/catalog.json` — Richer version of catalog_seed with more variants (VF3 Eco/Plus, VF7 Plus Panoramic, VF8 Plus, VF9 Plus) and additional fields (power, charging, usage_tags)

### SQLAlchemy Models (`src/models/catalog.py`)
- `Vehicle` — id, slug, name, brand, market, description, active
- `VehicleVariant` — id, vehicle_id, slug, name, price_vnd, seat_count, range_km, battery_kwh, active
- `Feature` — id, code, name, category
- `VariantFeature` — variant_id, feature_id, value
- `Source` — id, name, url, priority, published_at
- `CatalogFact` — id, vehicle_variant_id, attribute, value_text/value_numeric, unit, source_id, effective dates, verification_status
- `VehicleAsset` — id, vehicle_variant_id, asset_type, url, format, color_code, version
- `Hotspot` — id, asset_id, code, label, component, description, position_x/y/z, fact_attributes, suggested_questions

### Services
- `CatalogLoader` — reads catalog_seed.json, adapts to CatalogDocument schema, upserts to DB
- `RecommendationService` — deterministic scoring with hard filters (budget, seats, features), usage scoring
- `CatalogService` — CRUD, compare, experience endpoints
- `SessionService`, `LeadService`

### Agent
- LangGraph agent with guardrails → intent → extractor → questioner → recommend → respond

### Evaluation
- `eval/Golden/golden_cases_16.json` — 16 golden evaluation cases

### Sources Already Known (from catalog_seed.json)
- Product pages: VF3, VF5, VF6, VF7, VF8, VF9 on shop.vinfastauto.com
- FAQ: VF6 on vinfastauto.com
- Brochures: VF8 (04/2025), VF9 (06/2025) PDFs
- VF8 All New 2026 product page

## B. What Is Missing

### Data Gaps
1. **No raw data layer** — No `data/raw/` directory, no cached HTML/PDF source files
2. **No source registry** — No structured YAML/JSON of all discovered sources per vehicle
3. **Limited specifications** — Only price, range, battery, power, charging; missing dimensions, weight, torque, ADAS details, safety features, interior specs, exterior specs
4. **No Part taxonomy** — No customer-facing parts for 3D interaction
5. **No Part-Feature mapping** — No `part_feature_map.json`
6. **No Colors** — No structured color data
7. **No Customer-benefit layer** — No benefits/trade-offs per feature
8. **No Customer-need taxonomy** — usage_tags exist but no formal taxonomy
9. **No Image asset metadata** — No image discovery/registry
10. **No RAG knowledge base** — No `data/knowledge_sources/`
11. **No Behavioral event schema** — No `docs/behavior_event_schema.md`
12. **No 3D asset registry** — No `data/processed/3d_asset_registry.json`
13. **No Quality reports** — No `data/quality/` directory
14. **No Conflict detection** — No `source_conflicts.json`
15. **Golden cases** — Only 16 cases; need 200-300
16. **No data pipeline scripts** — No `scripts/data_pipeline/`
17. **No automated tests for data pipeline**

## C. What Will Be Reused

1. **SQLAlchemy models** — Extend, do not replace
2. **Existing catalog_seed.json IDs** — VF3/VF5/VF6/VF7/VF8/VF9 vehicle IDs from `src/data/catalog.json`
3. **CatalogDocument schema** — Extend for richer data
4. **Source provenance pattern** — source_id linking already established
5. **RecommendationService** — Data must feed into existing recommendation engine
6. **CatalogLoader** — May need minor extension for new fields

## D. What Will Be Added

### New Directory Structure
```
data/
  sources/
    vinfast_vehicle_registry.json
    vinfast_sources.yaml
    source_discovery_todo.md
  raw/
    vinfast/<vehicle_id>/html/
    vinfast/<vehicle_id>/pdf/
    vinfast/<vehicle_id>/metadata/
    vinfast/<vehicle_id>/images/
  processed/
    vehicles.json
    variants.json
    specifications.json
    features.json
    parts.json
    part_feature_map.json
    colors.json
    assets.json
    prices.json
    warranties.json
    sources.json
    3d_asset_registry.json
    customer_needs_taxonomy.json
  knowledge_sources/
    vinfast/
  quality/
    vinfast_catalog_report.json
    source_conflicts.json
    image_report.json
```

### New Scripts
```
scripts/data_pipeline/
  __init__.py
  source_discovery.py
  source_registry.py
  crawler.py
  html_extractor.py
  pdf_extractor.py
  image_collector.py
  vehicle_normalizer.py
  feature_normalizer.py
  parts_builder.py
  rag_builder.py
  validator.py
  quality_report.py
  golden_case_generator.py
  run_pipeline.py
```

### New Documentation
```
docs/
  data_pipeline.md
  data_sources.md
  catalog_schema.md
  part_feature_taxonomy.md
  rag_data_model.md
  3d_asset_pipeline.md
  behavior_event_schema.md
  data_refresh.md
```
