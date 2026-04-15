#!/usr/bin/env bash
set -euo pipefail

# ── Config ────────────────────────────────────────────────────────────────────
CONTAINER="auto-navigator-postgres-1"
DB="auto_navigator"
USER="postgres"
OUT_DIR="$(cd "$(dirname "$0")/.." && pwd)/tmp"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
OUT_FILE="$OUT_DIR/dump_${TIMESTAMP}.sql"
# ─────────────────────────────────────────────────────────────────────────────

mkdir -p "$OUT_DIR"

echo "Exporting database '$DB' from container '$CONTAINER'..."
docker exec "$CONTAINER" \
  pg_dump -U "$USER" -d "$DB" \
  --no-owner --no-acl --clean --if-exists \
  > "$OUT_FILE"

echo "Done: $OUT_FILE"
