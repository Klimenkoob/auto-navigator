#!/usr/bin/env bash
set -euo pipefail

# ── Config ────────────────────────────────────────────────────────────────────
CONTAINER="auto-navigator-postgres-1"
DB="auto_navigator"
USER="postgres"
# ─────────────────────────────────────────────────────────────────────────────

DUMP_FILE="${1:-}"

if [[ -z "$DUMP_FILE" ]]; then
  echo "Usage: $0 <path-to-dump.sql>"
  echo ""
  echo "Available dumps:"
  ls -1t "$(cd "$(dirname "$0")/.." && pwd)/tmp"/dump_*.sql 2>/dev/null | head -10 || echo "  (none found)"
  exit 1
fi

if [[ ! -f "$DUMP_FILE" ]]; then
  echo "Error: file not found: $DUMP_FILE"
  exit 1
fi

echo "Importing '$DUMP_FILE' into database '$DB' on container '$CONTAINER'..."
docker exec -i "$CONTAINER" \
  psql -U "$USER" -d "$DB" \
  < "$DUMP_FILE"

echo "Done."
