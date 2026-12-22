#!/usr/bin/env bash
# restore.sh [--yes] <path-or-s3-uri> - restore a pg_dump into the P-088
# postgres container. Stops the backend first, then starts it again.
set -euo pipefail

COMPOSE_DIR="/opt/p088"
TMP_DUMP=""

usage() {
  echo "Usage: $(basename "$0") [--yes] <path-or-s3-uri>" >&2
  exit 1
}

cleanup() {
  if [[ -n "$TMP_DUMP" ]]; then
    rm -f -- "$TMP_DUMP"
  fi
  return 0
}
trap cleanup EXIT

ASSUME_YES=0
SOURCES=()
for arg in "$@"; do
  case "$arg" in
    --yes) ASSUME_YES=1 ;;
    -h | --help) usage ;;
    -*) echo "ERROR: unknown option $arg" >&2; usage ;;
    *) SOURCES+=("$arg") ;;
  esac
done
if [[ ${#SOURCES[@]} -ne 1 ]]; then
  usage
fi
SOURCE="${SOURCES[0]}"

cd "$COMPOSE_DIR"
if [[ ! -f .env ]]; then
  echo "ERROR: $COMPOSE_DIR/.env not found" >&2
  exit 1
fi

set -a
# shellcheck source=/dev/null
. ./.env
set +a

: "${POSTGRES_USER:?POSTGRES_USER must be set in $COMPOSE_DIR/.env}"
: "${POSTGRES_DB:?POSTGRES_DB must be set in $COMPOSE_DIR/.env}"

if [[ "$SOURCE" == s3://* ]]; then
  : "${AWS_REGION:?AWS_REGION must be set in $COMPOSE_DIR/.env}"
  TMP_DUMP="/tmp/p088-restore-$(date -u +%Y%m%dT%H%M%SZ).dump"
  echo "==> Downloading $SOURCE"
  aws s3 cp "$SOURCE" "$TMP_DUMP" --region "$AWS_REGION"
  SOURCE="$TMP_DUMP"
fi

if [[ ! -f "$SOURCE" ]]; then
  echo "ERROR: dump file not found: $SOURCE" >&2
  exit 1
fi

if [[ "$ASSUME_YES" -ne 1 ]]; then
  echo "This REPLACES every object in database '$POSTGRES_DB' (user '$POSTGRES_USER')."
  echo "Dump: $SOURCE"
  if ! read -r -p "Type 'yes' to continue: " ANSWER; then
    echo "Aborted (no input)." >&2
    exit 1
  fi
  if [[ "$ANSWER" != "yes" ]]; then
    echo "Aborted." >&2
    exit 1
  fi
fi

echo "==> Stopping backend"
docker compose -f "$COMPOSE_DIR/compose.yml" stop backend

echo "==> Restoring into postgres"
if ! docker compose -f "$COMPOSE_DIR/compose.yml" exec -T postgres \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  --clean --if-exists --no-owner --no-privileges < "$SOURCE"; then
  echo "ERROR: pg_restore failed" >&2
  echo "==> Starting backend again" >&2
  docker compose -f "$COMPOSE_DIR/compose.yml" start backend || true
  exit 1
fi

echo "==> Starting backend"
docker compose -f "$COMPOSE_DIR/compose.yml" start backend

echo "RESTORE COMPLETE from $SOURCE"
