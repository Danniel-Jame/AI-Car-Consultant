# Phase 2 PostgreSQL runtime

`data/normalized/*.json`, `data/processed/parts.json`, and `data/knowledge/*.json`
are import inputs. The backend reads PostgreSQL at runtime. The migration
renames the older `vehicle_variants` and `catalog_facts` tables to `variants`
and `facts`. `catalog_seed.json` is a legacy test fixture;
`catalog_normalized.json` is a generated import artifact.

For Docker Compose, start PostgreSQL, run `python -m alembic upgrade head` in
the migrate service, then run `python -m scripts.load_catalog` in the seed
service. The loader is repeatable: stable primary keys are updated, and
variant/part feature links are rebuilt from the normalized snapshot. Unknown
availability remains SQL NULL with its per-variant verification status.

The Compose PostgreSQL service is available to local processes on
`localhost:5433`. Set `DATABASE_URL` to that PostgreSQL URL for local backend
processes. SQLite is used only in isolated tests.
