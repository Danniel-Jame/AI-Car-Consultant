# Catalog Schema Documentation

## Overview
The P-088 catalog uses a hierarchical schema: Vehicle → Variant → Features/Facts/Assets.

## Database Models (SQLAlchemy)

### Vehicle
| Field | Type | Description |
|---|---|---|
| id | String(64) PK | Vehicle ID (e.g., `vf6`) |
| slug | String(100) UNIQUE | URL-safe identifier |
| name | String(120) | Display name |
| brand | String(120) | Manufacturer |
| market | String(8) | Market code (VN) |
| description | Text | Vehicle description |
| active | Boolean | Currently available |

### VehicleVariant
| Field | Type | Description |
|---|---|---|
| id | String(64) PK | Variant ID (e.g., `vf6_plus`) |
| vehicle_id | FK → vehicles.id | Parent vehicle |
| slug | String(100) UNIQUE | URL-safe identifier |
| name | String(120) | Display name |
| price_vnd | BigInteger | Current price in VND |
| seat_count | Integer | Number of seats |
| range_km | Float | Driving range (km) |
| battery_kwh | Numeric(8,2) | Battery capacity |
| active | Boolean | Currently available |

### Feature
| Field | Type | Description |
|---|---|---|
| id | String(64) PK | Feature ID (e.g., `feature-blind_spot_warning`) |
| code | String(100) UNIQUE | Feature code |
| name | String(160) | Display name |
| category | String(80) | Feature category |

### CatalogFact
| Field | Type | Description |
|---|---|---|
| id | String(80) PK | Fact ID |
| vehicle_variant_id | FK → vehicle_variants.id | Variant |
| attribute | String(120) | Attribute name |
| value_text | Text | Text value |
| value_numeric | Numeric(18,4) | Numeric value |
| unit | String(40) | Unit of measurement |
| source_id | FK → sources.id | Data source |
| effective_from | DateTime | Start of validity |
| effective_to | DateTime | End of validity |
| verification_status | String(30) | VERIFIED / CONFLICT / MISSING |

## Processed Data Files
See `data/processed/` for deterministic JSON outputs:
- `vehicles.json` — Vehicle identities
- `variants.json` — Variant definitions
- `specifications.json` — Full specs with provenance
- `features.json` — Feature availability matrix
- `parts.json` — Semantic parts for 3D
- `part_feature_map.json` — Part ↔ Feature mapping
- `colors.json` — Color options
- `prices.json` — Price data
- `warranties.json` — Warranty terms
- `sources.json` — Source registry
