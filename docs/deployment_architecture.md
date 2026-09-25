# P-088 deployment architecture

## Local architecture

```text
Docker Compose
├── backend   p088-backend:local   FastAPI modular monolith
├── migrate   p088-backend:local   one-shot Alembic upgrade
├── postgres  postgres:16-alpine   persistent source of truth
└── redis     redis:7-alpine       optional cache infrastructure
```

The backend keeps Catalog, Compare, Recommendation, Session, Lead, Consultant
APIs, and the current LangGraph agent in one process. These modules communicate
through Python service and repository interfaces; there are no internal HTTP
calls between business modules.

PostgreSQL is the source of truth. Compose stores its files in the named
`postgres_data` volume. The backend receives its connection only through
`DATABASE_URL`, waits for the one-shot migration service to complete, and does
not run migrations on every replica startup.

Redis is provisioned and configured through `REDIS_URL` and `CACHE_ENABLED`.
Caching is disabled by default because the current catalog loader has no
application-level invalidation event. Redis failure therefore cannot prevent
core APIs from using PostgreSQL.

The Agent is not a separate container. It is currently an in-process LangGraph
module imported by the FastAPI chat route and has no independent entrypoint,
protocol, queue, or lifecycle. A future extraction boundary is `backend ->
agent runtime`, after those runtime contracts exist.

## Startup flow

```text
postgres healthy
      ↓
migrate: alembic upgrade head
      ↓
backend starts
```

Redis starts alongside this flow but is not a required backend dependency.

## Persistence and local operations

```bash
docker compose up --build -d
docker compose exec backend python -m scripts.load_catalog --file data/catalog/catalog_seed.json
docker compose down
docker compose up -d
```

The last two commands must preserve Sessions, Leads, and Catalog data. Running
`docker compose down -v` intentionally removes the PostgreSQL volume and is not
part of the normal workflow.

## Future AWS mapping

| Local component | Future AWS component |
|---|---|
| `p088-backend:local` | ECR image deployed on ECS or EC2 |
| in-process Agent | Same backend initially; later ECR + ECS/EC2/worker if justified |
| PostgreSQL container | Amazon RDS for PostgreSQL |
| Redis container | Amazon ElastiCache for Redis |
| Compose environment variables | AWS Secrets Manager and task/environment injection |

Docker Compose is only the local/demo orchestrator. Application code depends
on connection URLs, not Compose host assumptions. This document does not claim
that AWS infrastructure has been provisioned.
