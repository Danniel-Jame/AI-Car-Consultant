# Backend database and API operations

## Database setup

Docker Compose uses PostgreSQL as the persistent source of truth. The `migrate`
service applies Alembic revisions once, and the backend starts only after that
service succeeds:

```bash
docker compose up --build -d
docker compose exec backend python -m scripts.load_catalog --file data/catalog/catalog_seed.json
docker compose exec backend python -m scripts.load_leads --file data/leads_seed.json
```

The Docker connection uses `DATABASE_URL` with the synchronous `psycopg2`
driver. Unit tests intentionally keep isolated SQLite databases for speed and
safety; they never connect to the Compose development database.

The catalog and lead loaders are idempotent. Validate the lead seed without retaining changes with:

```bash
docker compose exec backend python -m scripts.load_leads --file data/leads_seed.json --dry-run
```

The lead loader requires canonical vehicle rows to exist. It also creates an empty persistent session for
each synthetic demo lead when that session is missing. It never runs automatically during application
startup.

## Start the API

For non-Docker development, provide an explicit `DATABASE_URL`, apply
migrations, then run:

```bash
uvicorn src.main:app --reload --port 8000
```

For Docker development:

```bash
docker compose up --build
```

The backend container does not run migrations itself. Compose runs the
one-shot `migrate` service, which reuses `p088-backend:local`. PostgreSQL data
is stored in the named `postgres_data` volume and survives ordinary
`docker compose down` / `docker compose up` cycles.

Redis is available at `REDIS_URL`, but application caching is disabled by
default (`CACHE_ENABLED=false`). It is intentionally not a source of truth and
the backend has no startup dependency on Redis. Catalog caching should only be
enabled after a loader-driven invalidation strategy and cache behavior tests
are added.

## API tools

- Swagger UI: `http://localhost:8000/docs`
- Postman: import `docs/postman_collection.json` and run the Session request before Create lead.
- Verified smoke results: `docs/api_smoke_check.md`

The Consultant lead endpoints are intentionally unauthenticated in the current scope and must be protected
before production exposure. Demo lead records are synthetic and must not be replaced with production data
in source control.
