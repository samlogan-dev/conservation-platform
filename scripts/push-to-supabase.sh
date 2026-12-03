#!/usr/bin/env bash
# Publish the portal's data to the hosted Supabase database.
#
# Ships the `analysis` and `portal` schemas and `corpus.taxa` only: aggregates and insights,
# never a record, coordinate or observer field. `feedback` is created if missing and never
# overwritten, so researchers' comments survive every publish. Run `npm run publish:build`
# first. The restore is one transaction: the site sees the old data or the new, never half.
#
#   npm --prefix backend run publish:push
#
# Needs backend/.env.supabase (git-ignored): SUPABASE_REF, LOADER_PASSWORD, PORTAL_READER_PASSWORD.
set -euo pipefail
cd "$(dirname "$0")/../backend"
set -a; . ./.env.supabase; set +a

# pg_dump/pg_restore must be 17+: use the ones in the local database container.
CONTAINER="${DB_CONTAINER:-conservation-platform-db-1}"
export PGPASSWORD="$LOADER_PASSWORD"
# The direct host (db.$SUPABASE_REF.supabase.co) is IPv6-only, and neither the container nor every
# network has IPv6, so every step goes through Supabase's IPv4 session pooler.
REMOTE_POOLER="host=aws-1-ap-southeast-2.pooler.supabase.com port=5432 dbname=postgres user=loader.$SUPABASE_REF sslmode=require"
REMOTE="$REMOTE_POOLER"
DUMP="$(mktemp -d)/publish.sql"

# Two dumps, because pg_dump ignores --schema once --table is given. Plain SQL, so both
# apply in one psql transaction.
echo "== dump (analysis, portal, corpus.taxa)"
docker exec "$CONTAINER" pg_dump -U platform -d platform --format=plain --clean --if-exists --no-owner --no-privileges \
  --schema=analysis --schema=portal --exclude-table-data=analysis.insights > "$DUMP"
docker exec "$CONTAINER" pg_dump -U platform -d platform --format=plain --clean --if-exists --no-owner --no-privileges \
  --table=corpus.taxa >> "$DUMP"
# Insights go separately, so notable records of taxa ALA protects (figures.protected) never leave
# this machine: portal.withheld_notable_records carries only how many there were.
PUBLISHED_INSIGHTS="select * from analysis.insights
  where not (insight_type = 'notable_record' and coalesce((figures->>'protected')::boolean, false))"
{
  echo "COPY analysis.insights FROM stdin;"
  docker exec "$CONTAINER" psql -U platform -d platform -v ON_ERROR_STOP=1 -c "copy ($PUBLISHED_INSIGHTS) to stdout"
  echo '\.'
} >> "$DUMP"
grep -c "^COPY " "$DUMP" | sed 's/^/   tables with data: /'

echo "== prepare remote"
psql "$REMOTE" -v ON_ERROR_STOP=1 -q <<'SQL'
create schema if not exists corpus;
SQL
psql "$REMOTE" -v ON_ERROR_STOP=1 -q -f db/migrations/020_feedback.sql

echo "== restore (single transaction)"
docker exec -i -e PGPASSWORD="$LOADER_PASSWORD" "$CONTAINER" \
  psql "$REMOTE_POOLER" --single-transaction -v ON_ERROR_STOP=1 -q < "$DUMP"

echo "== grants"
psql "$REMOTE" -v ON_ERROR_STOP=1 -q <<'SQL'
revoke all on schema analysis, portal, corpus, feedback from public;
grant usage on schema analysis, portal, corpus, feedback to portal_reader;
grant select on all tables in schema analysis, portal to portal_reader;
grant select on corpus.taxa to portal_reader;
-- The API counts recent entries for rate limiting and inserts new ones; it never serves them.
grant select, insert on feedback.entries to portal_reader;
do $$ declare r record; begin
  for r in select schemaname, tablename from pg_tables where schemaname in ('analysis', 'portal') loop
    execute format('analyze %I.%I', r.schemaname, r.tablename);
  end loop;
end $$;
analyze corpus.taxa;
SQL

echo "== check"
psql "$REMOTE" -At -c "select 'insights', count(*) from analysis.insights union all select 'taxa', count(*) from corpus.taxa union all select 'feedback', count(*) from feedback.entries"
PROTECTED=$(psql "$REMOTE" -At -c "select count(*) from analysis.insights where coalesce((figures->>'protected')::boolean, false)")
if [ "$PROTECTED" != "0" ]; then echo "!! $PROTECTED protected insights reached the hosted database" >&2; exit 1; fi
rm -f "$DUMP"
