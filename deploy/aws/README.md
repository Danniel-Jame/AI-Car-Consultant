# P-088 AWS host files

Repository-only files for the two Ubuntu 24.04 EC2 hosts in `ap-southeast-1`.
Nothing here runs against AWS by itself; bootstrap scripts and CI consume these
files. All paths below are repo-relative.

## Layout

| File | Purpose |
| --- | --- |
| `host/compose.yml` | Production compose stack (`name: p088`): Caddy (HTTPS) -> FastAPI backend -> Postgres 16. |
| `host/Caddyfile` | One site for `{$API_DOMAIN}`, `reverse_proxy backend:8000`, overwrites `X-Real-IP` with the real client IP (the backend rate limiter trusts it because `TRUST_PROXY_HEADERS=true`). |
| `host/.env.example` | Server environment template. Copy to `.env`, fill in the empty values. No real secrets. |
| `host/deploy.sh` | Deploy one image tag with health check and automatic rollback. |
| `host/backup.sh` | Nightly `pg_dump` -> `/var/backups/p088` -> S3. |
| `host/restore.sh` | Restore a dump (local path or `s3://` URI) into the postgres container. |
| `userdata-app.sh` | cloud-init user-data for the app host. |
| `userdata-runner.sh` | cloud-init user-data for the GitHub Actions runner host. |
| `iam/trust-ec2.json` | EC2 instance role trust policy. |
| `iam/app-policy.json` | App host role policy (use together with AWS managed `AmazonSSMManagedInstanceCore`). |
| `iam/runner-policy.json` | Runner role policy (also with `AmazonSSMManagedInstanceCore`). |
| `s3-lifecycle.json` | Bucket lifecycle: `backups/` expire 14 days, `releases/` expire 7 days, abort incomplete multipart uploads after 1 day. |

The `host/` directory is installed on the app machine at `/opt/p088`. The deploy
job copies `host/*` there and must never overwrite `/opt/p088/.env`.

## App host bootstrap

1. Launch Ubuntu 24.04 with `userdata-app.sh` as cloud-init user-data, tag the
   instance `Role=p088-app`, attach an instance profile with
   `AmazonSSMManagedInstanceCore` + `iam/app-policy.json`.
2. Put `/opt/p088/.env` in place from `host/.env.example` (secrets are entered
   once, by hand) and create the S3 bucket with `s3-lifecycle.json`.
3. IAM files use literal `ACCOUNT_ID` / `OPS_BUCKET` placeholders; substitute
   them before `aws iam create-role` / `put-role-policy` / `put-bucket-lifecycle-configuration`.

## Deploy

```bash
sudo /opt/p088/deploy.sh <image_tag>     # e.g. 20261015-120000-abc1234
```

1. Logs in to ECR and pulls `$ECR_REGISTRY/p088-backend:<image_tag>`.
2. Saves `.env.bak`, rewrites the `BACKEND_IMAGE=` line in `/opt/p088/.env`.
3. Starts postgres, waits for readiness, runs `alembic upgrade head`.
4. `docker compose up -d --remove-orphans`, then polls
   `https://$API_DOMAIN/health` up to 40 times (5s apart) for `"status": "ok"`.
   If HTTPS never answers (first deploy, certificate still issuing) but the
   backend answers inside the container, the deploy is accepted with a WARNING.
5. Success: prunes images older than 72h and prints `DEPLOYED <tag>`.

**Rollback:** automatic. If a previous real image existed (not empty, not
`placeholder`), the script restores `.env.bak`, runs `docker compose up -d`,
prints `ROLLED BACK to <previous>` and notifies Discord; exit code is 1 either
way. DB migrations are *not* rolled back. `DISCORD_WEBHOOK_URL` is optional and
only used for failure reports.

## Pipeline (push main)

1. CI runs (ruff, migrations, seed, tests) on the self-hosted runner.
2. Backend deploy: builds the image tagged with the commit, uploads `host/` to S3 and runs
   `/opt/p088/deploy.sh <tag>` via SSM (migrations, health check, automatic rollback). Caddy and the
   monitoring stack are recreated only when their tracked files changed.
3. Frontend deploy to Vercel (`pull`/`build`/`deploy --prebuilt`). Needs SSM
   `/p088/runner/VERCEL_TOKEN`; create a token at https://vercel.com/account/tokens and store it with
   `aws ssm put-parameter --profile p088 --region ap-southeast-1 --type SecureString --name /p088/runner/VERCEL_TOKEN --value "<token>"`.
   Without it the frontend step warns and is skipped.
4. A Discord summary reports the backend and frontend results.

## Backup / restore

- Cron `/etc/cron.d/p088-backup` runs `/opt/p088/backup.sh` at 19:00 UTC
  (02:00 ICT) into `/var/log/p088-backup.log`.
- `backup.sh` writes `p088-<UTC timestamp>.dump` (fails if under 1 KB), uploads
  it to `s3://$OPS_BUCKET/backups/`, keeps the 3 newest local dumps, and prints
  the S3 URI. Failures post to Discord.
- Restore (destructive; stops the backend first, starts it again after):

```bash
sudo /opt/p088/restore.sh --yes s3://$OPS_BUCKET/backups/p088-<ts>.dump
sudo /opt/p088/restore.sh /var/backups/p088/p088-<ts>.dump
```

## Runner host

`userdata-runner.sh` installs build tools, Docker (CE + buildx + compose), the
AWS CLI, creates user `ghrunner` (docker group), unpacks the latest Actions
runner into `/home/ghrunner/actions-runner` and runs
`bin/installdependencies.sh`. It does **not** register the runner: the
registration token lives one hour, so run `config.sh` by hand after bootstrap.

## Load test

`loadtest/catalog-browse.js` is a read-only k6 script for the public catalog
API (list, filters, vehicle detail, health); chat is excluded because it calls
the paid LLM and is rate limited per IP. Two modes via `MODE`: `browse` = 50
then 100 concurrent visitors with 1-3 s think time (realistic traffic),
`stress` = 100 VUs without think time (maximum throughput). Run it from
another machine (e.g. the CI runner) so the app host is not measured under its
own load:

```bash
docker run --rm -v "$PWD/deploy/aws/loadtest:/scripts:ro" -v /tmp/k6out:/out \
  -e BASE_URL=https://<API_DOMAIN> -e MODE=browse \
  grafana/k6:0.54.0 run /scripts/catalog-browse.js
```

## Rules

- Shell scripts are LF-only with `#!/usr/bin/env bash` and must run on Ubuntu 24.04.
- No real secrets, keys, account IDs or IPs are committed here.

## Monitoring

Self-hosted, open source, on the app host as a separate compose project `p088-mon`
(`host/monitoring/`): Prometheus (15 days retention), Grafana, node-exporter (host CPU/RAM/disk),
cAdvisor (per-container CPU/RAM), postgres-exporter, plus Caddy's built-in HTTP metrics
(request rate, latency, status codes) scraped from the internal `:2020` site. `deploy.sh`
syncs the files but does not start or restart the stack; after changing them run:

```bash
docker compose --env-file /opt/p088/.env -f /opt/p088/monitoring/compose.yml up -d
```

- Grafana: `https://<API_DOMAIN>/grafana/`, user `admin`, dashboard **P-088 / P-088 Overview**.
- Password: `aws ssm get-parameter --name /p088/app/GRAFANA_ADMIN_PASSWORD --with-decryption --query Parameter.Value --output text --profile p088 --region ap-southeast-1`
  (copied into `GRAFANA_ADMIN_PASSWORD` in `/opt/p088/.env`).
- Alert rules (`host/monitoring/rules.yml`: RAM, disk, CPU, 5xx, p95 latency, backend/Postgres down, stale backup)
  show in Grafana and Prometheus.
- Alerts: Prometheus -> Alertmanager -> Discord for the rules above; backup/deploy failures post to Discord
  from the host; AWS alarms (instance, Route 53 uptime, budget) go to email via SNS.
