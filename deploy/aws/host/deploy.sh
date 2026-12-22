#!/usr/bin/env bash
# deploy.sh <image_tag> - deploy one backend image tag on the P-088 app host.
# Installed at /opt/p088/deploy.sh, run as root. Rolls back the previous image
# on failure (DB migrations are not rolled back).
set -euo pipefail

COMPOSE_DIR="/opt/p088"
STATE_DIR="/var/lib/p088/applied"

usage() {
  echo "Usage: $(basename "$0") <image_tag>" >&2
  exit 1
}

hash_of() {
  find "$@" -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1
}

notify() {
  # Best-effort Discord notification; never fails the script.
  [[ -n "${DISCORD_WEBHOOK_URL:-}" ]] || return 0
  {
    local payload
    payload="$(jq -n --arg c "$1" '{content: $c}')"
    curl -fsS --max-time 10 -H 'Content-Type: application/json' \
      -d "$payload" "$DISCORD_WEBHOOK_URL" >/dev/null
  } >/dev/null 2>&1 || true
  return 0
}

fail() {
  # $1 = reason. Restores the previous BACKEND_IMAGE when one really existed.
  # Note: DB migrations are not rolled back.
  local reason="$1"
  echo "ERROR: $reason" >&2
  if [[ -n "${PREV_IMAGE:-}" && "${PREV_IMAGE}" != *placeholder* ]]; then
    cp .env.bak .env
    # .env was sourced into this shell, and compose prefers shell vars over .env
    export BACKEND_IMAGE="$PREV_IMAGE"
    if docker compose up -d; then
      echo "ROLLED BACK to $PREV_IMAGE" >&2
      notify "P-088 deploy \`$TAG\` failed on $(hostname): $reason. Rolled back to \`$PREV_IMAGE\`."
    else
      echo "ERROR: rollback to $PREV_IMAGE did not come up cleanly" >&2
      notify "P-088 deploy \`$TAG\` failed on $(hostname): $reason. Rollback to \`$PREV_IMAGE\` ALSO FAILED."
    fi
  else
    echo "No previous image to roll back to (first deploy), PREV_IMAGE='${PREV_IMAGE:-}'" >&2
    notify "P-088 deploy \`$TAG\` failed on $(hostname): $reason. No previous image to roll back to."
  fi
  exit 1
}

[[ $# -eq 1 ]] || usage
TAG="$1"

if [[ "${EUID}" -ne 0 ]]; then
  echo "ERROR: deploy.sh must run as root" >&2
  exit 1
fi

mkdir -p "$STATE_DIR"

cd "$COMPOSE_DIR"
if [[ ! -f .env ]]; then
  echo "ERROR: $COMPOSE_DIR/.env not found (copy .env.example and fill it in)" >&2
  exit 1
fi

set -a
# shellcheck source=/dev/null
. ./.env
set +a

: "${AWS_REGION:?AWS_REGION must be set in $COMPOSE_DIR/.env}"
: "${ECR_REGISTRY:?ECR_REGISTRY must be set in $COMPOSE_DIR/.env}"
: "${API_DOMAIN:?API_DOMAIN must be set in $COMPOSE_DIR/.env}"
: "${POSTGRES_USER:?POSTGRES_USER must be set in $COMPOSE_DIR/.env}"
: "${POSTGRES_DB:?POSTGRES_DB must be set in $COMPOSE_DIR/.env}"

PREV_IMAGE="$(grep -E '^BACKEND_IMAGE=' .env | head -n 1 | cut -d= -f2- || true)"
NEW_IMAGE="$ECR_REGISTRY/p088-backend:$TAG"

echo "==> Logging in to ECR ($ECR_REGISTRY)"
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$ECR_REGISTRY"

echo "==> Pulling $NEW_IMAGE"
docker pull "$NEW_IMAGE"

cp .env .env.bak
sed -E "s|^BACKEND_IMAGE=.*|BACKEND_IMAGE=$NEW_IMAGE|" .env.bak > .env
if ! grep -qxF "BACKEND_IMAGE=$NEW_IMAGE" .env; then
  cp .env.bak .env
  echo "ERROR: could not rewrite BACKEND_IMAGE in $COMPOSE_DIR/.env" >&2
  exit 1
fi
# .env was sourced into this shell, and compose prefers shell vars over .env
export BACKEND_IMAGE="$NEW_IMAGE"

echo "==> Starting postgres"
docker compose up -d postgres

PG_READY=0
for _ in $(seq 1 30); do
  if docker compose exec -T postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
    PG_READY=1
    break
  fi
  sleep 2
done
if [[ "$PG_READY" -ne 1 ]]; then
  fail "postgres did not become ready within 60s"
fi

echo "==> Running migrations"
if ! docker compose run --rm --no-deps backend python -m alembic upgrade head; then
  fail "alembic upgrade head failed"
fi

echo "==> Recreating services"
if ! docker compose up -d --remove-orphans; then
  fail "docker compose up -d failed"
fi

# Caddy bind-mounts a single file, so a plain `compose up` keeps the stale
# content until the container is recreated.
CADDY_HASH="$(hash_of Caddyfile)"
if [[ ! -f "$STATE_DIR/caddy.sha256" || "$(cat "$STATE_DIR/caddy.sha256")" != "$CADDY_HASH" ]]; then
  echo "==> Caddyfile changed, recreating caddy"
  if ! docker compose up -d --force-recreate --no-deps caddy; then
    fail "docker compose up -d --force-recreate caddy failed"
  fi
fi

echo "==> Health checking https://$API_DOMAIN/health (up to 40 attempts, 5s apart)"
HTTPS_ANSWERED=0
HEALTHY=0
for _ in $(seq 1 40); do
  CODE="$(curl -sS --max-time 8 --resolve "$API_DOMAIN:443:127.0.0.1" \
    -o /tmp/p088-health.json -w '%{http_code}' \
    "https://$API_DOMAIN/health" 2>/dev/null)" || CODE="000"
  if [[ "$CODE" != "000" ]]; then
    HTTPS_ANSWERED=1
    if [[ "$CODE" == "200" ]] && grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"' /tmp/p088-health.json; then
      HEALTHY=1
      break
    fi
  fi
  sleep 5
done

if [[ "$HEALTHY" -ne 1 && "$HTTPS_ANSWERED" -eq 0 ]]; then
  # First deploy: Caddy may still be issuing the TLS certificate, so HTTPS
  # never answers. Fall back to the backend container directly.
  if docker compose exec -T backend python -c "import urllib.request,sys; sys.exit(0 if b'ok' in urllib.request.urlopen('http://localhost:8000/health').read() else 1)"; then
    echo "WARNING: HTTPS did not answer on https://$API_DOMAIN/health" >&2
    echo "WARNING: backend /health answered OK inside the container; treating deploy as healthy" >&2
    HEALTHY=1
  fi
fi

if [[ "$HEALTHY" -ne 1 ]]; then
  fail "health check failed after 40 attempts against https://$API_DOMAIN/health"
fi

echo "$CADDY_HASH" > "$STATE_DIR/caddy.sha256"

# Monitoring is a separate compose project. Recreate it when its files change
# or when Prometheus is not running. Monitoring must never block a release.
MON_HASH="$(hash_of monitoring)"
PROM_RUNNING="$(docker inspect -f '{{.State.Running}}' p088-prometheus 2>/dev/null || true)"
if [[ ! -f "$STATE_DIR/monitoring.sha256" || "$(cat "$STATE_DIR/monitoring.sha256")" != "$MON_HASH" || "$PROM_RUNNING" != "true" ]]; then
  echo "==> Monitoring changed, recreating monitoring stack"
  if docker compose --env-file "$COMPOSE_DIR/.env" -f "$COMPOSE_DIR/monitoring/compose.yml" up -d --force-recreate --remove-orphans; then
    echo "$MON_HASH" > "$STATE_DIR/monitoring.sha256"
  else
    echo "WARNING: monitoring stack recreate failed; continuing deploy" >&2
    notify "P-088 deploy \`$TAG\` on $(hostname): WARNING monitoring stack recreate failed (release not blocked)."
  fi
fi

echo "==> Pruning dangling images older than 72h"
docker image prune -af --filter "until=72h" || true

echo "DEPLOYED $TAG"
