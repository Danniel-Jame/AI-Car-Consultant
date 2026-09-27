# Backend milestone and AWS deployment

## Current scope

The current deliverable is the VinFast data pipeline, PostgreSQL catalog,
FastAPI endpoints, sessions, leads, and the in-process recommendation agent.
AR and 3D interaction are deferred. Existing AR assets and code remain for a
later feature; they are not a deployment requirement.

The normalized snapshot contains 7 vehicle records, 13 variants, 150 verified
specification facts, and 13 MSRP rows matched to the September 2026 official
price document. Some variant-specific features have matching source locators;
other feature entries and nine legacy color entries remain reference values.
Twelve VF 8 All New exterior colors have exact matching official page locators.
Four specification facts remain unverified: VF 6 Eco/Plus curb weight and
VF 8 All New curb weight/fast charging time. The official launch article says
charging takes less than 30 minutes, which does not verify the stored exact
value of 30 minutes. The VF 5 ground clearance was corrected from 175 to
160 mm using its official brochure extract.
A source URL
alone does not establish verification. The official sites have blocked direct
automated fetching (HTTP 403); reviewed web/PDF extracts were transcribed from
official pages, but full original HTML/PDF files are not archived in the repo.
Therefore the dataset must not be described as a complete live crawl.
The latest machine-readable coverage report is
`data/quality/dataset_readiness.json`; it currently reports `PARTIAL`.

## Rebuild and load data

```bash
python -m scripts.data_pipeline.run_pipeline --all
docker compose up --build -d
docker compose ps
curl http://localhost:8000/health
```

`--all` validates processed and normalized references, builds the serving
catalog, and writes a quality report. Compose runs migration, then loads the
serving catalog, then starts the API. The frontend starts only with
`docker compose --profile frontend up`.

Before calling a new fact verified, archive the source page or PDF, record the
exact section/page locator, update normalized facts and related processed
values, then rebuild and review the quality report. Keep unknown values null.

## AWS production path

Target architecture: ECR image, ECS Fargate service behind an HTTPS Application
Load Balancer, and private RDS PostgreSQL. Use Secrets Manager for
`DATABASE_URL`, `OPENAI_API_KEY`, and `CONSULTANT_API_KEY`. Set
`APP_ENV=production`, `CORS_ORIGINS` to the actual frontend origin, and
`CACHE_ENABLED=false`. The ECS task needs outbound access for the LLM provider.
RDS should accept port 5432 only from the ECS task security group. The load
balancer health check is `/health`.

Deployment order:

1. Create VPC/subnets, private RDS PostgreSQL, ECS cluster, ECR repository,
   HTTPS load balancer, and the three secrets. Arrange backups and log retention.
2. Build and push this Dockerfile to ECR.
3. Run a one-off ECS task using the image with
   `python -m alembic upgrade head` and the production database secret.
4. Run a second one-off task with
   `python -m scripts.load_catalog --file data/catalog/catalog_normalized.json`.
5. Start the ECS API service on port 8000. Confirm `/health`, catalog endpoints,
   and consultant API key protection through the HTTPS endpoint.

Do not use the local Compose PostgreSQL password or expose RDS publicly. Actual
AWS provisioning requires an account/role, region, network and domain choices.
