#!/bin/bash
# Back up the app database (one dated dump a day, last 14 kept) and mirror the pipeline results.
# Usage: ./backup.sh [backup folder]   (default ~/BodyZero-backups). Keep the folder on an encrypted disk:
# it holds athlete data covered by the pilot protocol.
set -euo pipefail
cd "$(dirname "$0")"
DEST="${1:-$HOME/BodyZero-backups}"
RESULTS=$(grep -E '^PIPELINE_RESULTS_PATH=' backend/.env | cut -d= -f2-)
DB=$(grep -E '^DATABASE_URL=' backend/.env | cut -d= -f2-)
mkdir -p "$DEST/db" && chmod 700 "$DEST"
pg_dump --no-owner "$DB" | gzip > "$DEST/db/bodyzero-$(date +%F).sql.gz"
ls -1t "$DEST"/db/*.sql.gz | tail -n +15 | xargs rm -f            # keep the newest 14 dumps
rsync -a --delete "$RESULTS/" "$DEST/results/"                  # results incl. pose caches, so re-runs work without videos
echo "Backed up to $DEST"
