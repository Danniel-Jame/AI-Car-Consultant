#!/usr/bin/env bash
# backup.sh - nightly pg_dump of the P-088 database, uploaded to S3.
# Installed at /opt/p088/backup.sh; run by /etc/cron.d/p088-backup as root.
set -euo pipefail

COMPOSE_DIR="/opt/p088"
BACKUP_DIR="/var/backups/p088"
KEEP_LOCAL=3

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
  echo "ERROR: $1" >&2
  return 1
}

trap 'notify "P-088 backup FAILED on $(hostname)"' ERR

if [[ ! -f "$COMPOSE_DIR/.env" ]]; then
  fail "$COMPOSE_DIR/.env not found"
fi

set -a
# shellcheck source=/dev/null
. "$COMPOSE_DIR/.env"
set +a

: "${AWS_REGION:?AWS_REGION must be set in $COMPOSE_DIR/.env}"
: "${OPS_BUCKET:?OPS_BUCKET must be set in $COMPOSE_DIR/.env}"
: "${POSTGRES_USER:?POSTGRES_USER must be set in $COMPOSE_DIR/.env}"
: "${POSTGRES_DB:?POSTGRES_DB must be set in $COMPOSE_DIR/.env}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

FILE="p088-$(date -u +%Y%m%dT%H%M%SZ).dump"
DUMP_PATH="$BACKUP_DIR/$FILE"

cd "$COMPOSE_DIR"
docker compose -f "$COMPOSE_DIR/compose.yml" exec -T postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$DUMP_PATH"

SIZE="$(stat -c %s "$DUMP_PATH")"
if (( SIZE < 1024 )); then
  fail "dump $DUMP_PATH is only ${SIZE} bytes, treating as failure"
fi

aws s3 cp "$DUMP_PATH" "s3://$OPS_BUCKET/backups/$FILE" --region "$AWS_REGION"

# Freshness metric for Prometheus (node-exporter textfile collector); BackupStale alerts on it.
TEXTFILE_DIR="/var/lib/node_exporter/textfile"
mkdir -p "$TEXTFILE_DIR"
cat > "$TEXTFILE_DIR/p088_backup.prom.tmp" <<METRIC
# HELP p088_backup_last_success_timestamp_seconds Unix time of the last successful P-088 backup upload.
# TYPE p088_backup_last_success_timestamp_seconds gauge
p088_backup_last_success_timestamp_seconds $(date +%s)
# HELP p088_backup_last_size_bytes Size of the last successful P-088 backup dump.
# TYPE p088_backup_last_size_bytes gauge
p088_backup_last_size_bytes $SIZE
METRIC
mv "$TEXTFILE_DIR/p088_backup.prom.tmp" "$TEXTFILE_DIR/p088_backup.prom"

# Keep only the newest local dumps.
OLD_DUMPS="$(ls -1t "$BACKUP_DIR"/p088-*.dump 2>/dev/null | tail -n +$((KEEP_LOCAL + 1)) || true)"
if [[ -n "$OLD_DUMPS" ]]; then
  while IFS= read -r old; do
    rm -f -- "$old"
  done <<<"$OLD_DUMPS"
fi

echo "s3://$OPS_BUCKET/backups/$FILE"
