# Vehicle Catalog

The catalog is the source of truth for vehicle prices, core specifications, features, and interactive
experience metadata. LLM responses must use this data instead of model memory for factual claims.

## Schema

```mermaid
erDiagram
    VEHICLE ||--o{ VEHICLE_VARIANT : has
    VEHICLE_VARIANT ||--o{ VARIANT_FEATURE : includes
    FEATURE ||--o{ VARIANT_FEATURE : classifies
    VEHICLE_VARIANT ||--o{ CATALOG_FACT : records
    SOURCE ||--o{ CATALOG_FACT : verifies
    VEHICLE_VARIANT ||--o{ VEHICLE_ASSET : presents
    VEHICLE_ASSET ||--o{ HOTSPOT : contains

    VEHICLE {
        string id PK
        string slug UK
        string name
        string market
        boolean active
    }
    VEHICLE_VARIANT {
        string id PK
        string vehicle_id FK
        bigint price_vnd
        int seat_count
        float range_km
        decimal battery_kwh
        boolean active
    }
    CATALOG_FACT {
        string id PK
        string vehicle_variant_id FK
        string attribute
        string value_text
        decimal value_numeric
        string unit
        datetime effective_from
        datetime effective_to
        datetime last_verified_at
        string verification_status
    }
```

Frequently filtered values live on `vehicle_variants`; `catalog_facts` provides provenance and history for
facts that can change over time. Assets and hotspots support a 2D fallback and future GLB/AR experiences.

## Setup

Docker Compose uses PostgreSQL:

```env
DATABASE_URL=postgresql+psycopg2://p088:<password>@postgres:5432/p088
```

Then run:

```bash
docker compose up --build -d
docker compose exec backend python -m scripts.load_catalog --file data/catalog/catalog_seed.json --dry-run
docker compose exec backend python -m scripts.load_catalog --file data/catalog/catalog_seed.json
```

Isolated unit tests continue to use SQLite in memory; the production/default
Docker path does not depend on `data/app.db`.

The loader validates the whole document before writing, synchronizes it as a complete snapshot, uses stable IDs
for upserts, commits atomically, and can be run repeatedly without duplicate rows. `catalog_seed.json` is the
canonical handoff format; the loader adapts it to the existing persistence model while retaining canonical
vehicle and variant IDs.

## API

All routes use the `/api/v1/catalog` prefix:

- `GET /vehicles` — paginated catalog with price, seat, range, feature, market, and sort filters.
- `GET /vehicles/{id-or-slug}` — vehicle and its active variants.
- `GET /variants/{id-or-slug}` — variant facts, sources, features, assets, and hotspots.
- `GET /compare?variant_ids=a,b` — deterministic comparison of two or three variants.
- `GET /variants/{id-or-slug}/experience` — 3D assets and hotspots, with a 2D fallback mode.
- `GET /filters` — valid filter metadata for the frontend.

Swagger documentation is available at `/docs` while the FastAPI application is running.

The P0 public contract reuses the same Catalog service:

- `GET /api/v1/vehicles`
- `GET /api/v1/vehicles/{vehicle_id}`
- `POST /api/v1/compare` with JSON body `{"variant_ids": ["variant-id-1", "variant-id-2"]}`
