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

## Demo roles (customer + consultant)

Local/demo environments can seed exactly two role-correct accounts idempotently via
`python -m scripts.seed_demo_users`. Credentials come only from the environment;
production refuses to run it (`APP_ENV=production` raises):

```bash
DEMO_CUSTOMER_USERNAME=demo_customer DEMO_CUSTOMER_PASSWORD=change-me \
DEMO_CONSULTANT_USERNAME=demo_consultant DEMO_CONSULTANT_PASSWORD=change-me \
python -m scripts.seed_demo_users
```

Passwords go through the normal bcrypt hash path and the accounts use the real
`User` model plus `/api/v1/auth/token` login. Re-running with the same
usernames is a no-op (returns 2); omitting all four variables seeds nothing
(returns 0). Docker Compose runs this automatically as the `seed-demo-users`
service after catalog seeding.

## Demo world (admin, consultants, customers, 60-day history)

`python -m scripts.create_demo_accounts --reset` rebuilds the full local demo roster through the API.
Docker Compose runs it as `seed-demo-world` with `--ensure`: an empty database is seeded once; a
database with users is never wiped, only the roster's staff are recreated if missing and every
existing roster login is re-synced. With `DEMO_ACCOUNT_PASSWORD` set (at least
`STAFF_PASSWORD_MIN_LENGTH` characters) every demo account uses that password, so teammates sharing
the value share the logins; otherwise passwords are random per machine and listed in the gitignored
`.local/demo-accounts.md` (bind-mounted into the seed container). Production refuses to seed.

RBAC truth: `/api/v1/profile`, `/api/v1/chat`, `/api/v1/sessions/*`,
`/api/v1/recommendations`, `/api/v1/leads`, `/api/v1/test-drive-requests`,
`/api/v1/feedback` require the `customer` role; `/api/v1/consultant/*`
(including `/consultant/analytics/conversion`) require the `consultant` role.
Anonymous requests get 401; wrong-role requests get 403; cross-user sessions
and unassigned leads get 403/404 without leaking existence.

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

For a container start driven by `scripts/start_backend.py`, the process applies
`alembic upgrade head` and then starts the API without seeding, so an idle
service wakes quickly. To load the catalog and demo users on start, set
`RUN_STARTUP_SEED=true` (or run `python -m scripts.load_catalog` /
`python -m scripts.seed_demo_users` once).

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

Consultant lead and analytics endpoints require the `consultant` role (see RBAC
above). Demo lead records are synthetic and must not be replaced with
production data in source control.

## Conversion analytics

`GET /api/v1/consultant/analytics/conversion` (consultant role only) aggregates
PostgreSQL without any LLM call:

- `conversations`: distinct sessions with at least one persisted user message.
- `recommendation_reached`: distinct sessions with a persisted `recommended`
  session variant.
- `leads`: total lead rows.
- `test_drive_requests`: total test-drive rows.
- `conversation_to_lead_rate`: distinct lead sessions with a user message divided
  by `conversations` (0 when no conversations).
- `lead_to_test_drive_rate`: distinct leads with a test drive divided by `leads`
  (0 when no leads).

## Backend E2E proof

Real PostgreSQL plus the real FastAPI app; only external LLM transport is
mocked by the shared test fixture:

```bash
python -m pytest tests/e2e/ -v
```

The suite covers demo auth for both roles, RBAC, multi-turn profile,
session memory, grounded 1–3 recommendation, personalized compare, TCO,
lead handoff, consultant context, HITL review, test drive, feedback,
conversion analytics, and ORM-session persistence. Deterministic factual
regression (50 catalog facts + 2 legacy claims = 52 cases) runs inside the
same fixture via `scripts/run_factual_eval.py`.
