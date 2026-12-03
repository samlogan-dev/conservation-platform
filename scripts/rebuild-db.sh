#!/usr/bin/env bash
# Rebuild the local database from the frozen snapshots in backend/data/snapshots (no network).
set -euo pipefail
cd "$(dirname "$0")/../backend"
step() { echo; echo "=== $(date '+%H:%M:%S') $* ==="; }
step migrate;               npm run db:migrate
step "adapt corpus";        npm run ingest -- adapt threatened-2015-2026-09
# Records of listed populations filed under their species (db/migrations/023), once harvested.
if [ -d data/snapshots/listing-members-koala-2015-2026-09 ]; then
  step "adapt koala members"; npm run ingest -- adapt listing-members-koala-2015-2026-09
fi
step "effort all";          npm run ingest -- effort-load
for g in Aves Mammalia Reptilia Amphibia Plantae; do
  step "effort $g";         npm run ingest -- effort-load --group=$g
done
step "regions";             npm run ingest -- regions-load
step "calculated run";      npm run analyse -- calculated
step "baseline";            npm run analyse -- baseline || echo "baseline step failed (non-fatal)"
step done
