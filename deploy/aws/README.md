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

## Rules

- Shell scripts are LF-only with `#!/usr/bin/env bash` and must run on Ubuntu 24.04.
- No real secrets, keys, account IDs or IPs are committed here.
