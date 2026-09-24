# Backend database and API operations

## Local database setup

The development default is `sqlite:///./data/app.db`. Apply schema migrations and load the canonical
catalog before loading demo leads:

```bash
python -m alembic upgrade head
python -m scripts.load_catalog --file data/catalog/catalog_seed.json
python -m scripts.load_leads --file data/leads_seed.json
```

The catalog and lead loaders are idempotent. Validate the lead seed without retaining changes with:

```bash
python -m scripts.load_leads --file data/leads_seed.json --dry-run
```

The lead loader requires canonical vehicle rows to exist. It also creates an empty persistent session for
each synthetic demo lead when that session is missing. It never runs automatically during application
startup.

## Start the API

For local development after migration:

```bash
uvicorn src.main:app --reload --port 8000
```

For Docker development:

```bash
docker compose up --build
```

The container command runs `alembic upgrade head` once before starting Uvicorn. Compose bind-mounts
`./data` at `/app/data`, so SQLite state survives container recreation. Do not run multiple Uvicorn workers
against this SQLite database; use a server database when write concurrency becomes a production need.

## API tools

- Swagger UI: `http://localhost:8000/docs`
- Postman: import `docs/postman_collection.json` and run the Session request before Create lead.
- Verified smoke results: `docs/api_smoke_check.md`

The Consultant lead endpoints are intentionally unauthenticated in the current scope and must be protected
before production exposure. Demo lead records are synthetic and must not be replaced with production data
in source control.
