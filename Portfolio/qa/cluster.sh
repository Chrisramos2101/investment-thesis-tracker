#!/bin/sh
set -eu
umask 077
if [ "$1" = check ]; then pgdir=$(mktemp -d); else pgdir=/var/lib/postgresql/data/ttclassic; mkdir -p "$pgdir"; fi
password(){
 if [ ! -s "$pgdir/$1" ]; then node -p "require('crypto').randomBytes(32).toString('hex')" > "$pgdir/$1"; fi
 cat "$pgdir/$1"
}
export PGHOST=127.0.0.1 PGPORT=55441 PGUSER=postgres
export PGPASSWORD=$(password key)
if [ ! -f "$pgdir/data/PG_VERSION" ]; then
initdb -D "$pgdir/data" -U postgres --locale=C -E UTF8 --auth=scram-sha-256 --pwfile="$pgdir/key" >/dev/null
fi
pg_ctl -D "$pgdir/data" -o "-k '' -h 127.0.0.1 -p 55441 -c shared_buffers=16MB -c max_connections=28" -l "$pgdir/log" -w start
cleanup(){
  if [ -n "${pid:-}" ]; then kill "$pid" 2>/dev/null || true; fi
  pg_ctl -D "$pgdir/data" -m fast -w stop
  if [ "$1" = check ]; then rm -rf "$pgdir"; fi
}
trap 'cleanup "$1"' EXIT
trap 'exit 0' TERM INT
if [ "$1" = check ]; then
  export TEST_DATABASE_URL="postgresql://postgres:$PGPASSWORD@127.0.0.1:55441/postgres"
  node qa/check.mjs
  exit 0
fi
pass=$(password visitor)
acct=$(password account)
if [ "$(psql -At -d postgres -c "SELECT to_regclass('user_access_management.users') IS NULL")" = t ]; then
psql -d postgres -v ON_ERROR_STOP=1 <<SQL
BEGIN;
CREATE ROLE visitor LOGIN PASSWORD '$pass' CONNECTION LIMIT 10;
CREATE ROLE tt_accounts LOGIN PASSWORD '$acct' CONNECTION LIMIT 12;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT TEMPORARY ON DATABASE postgres TO visitor;
\i /app/qa/initial.sql
GRANT USAGE ON SCHEMA user_access_management,investment_thesis_management,research_management TO tt_accounts;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA user_access_management,investment_thesis_management,research_management TO tt_accounts;
COMMIT;
SQL
fi
node artifacts/api-server/dist/snapshot.mjs save /tmp/classic.snapshot
touch /tmp/backup-ready
export TT_USAGE_FILE="$pgdir/market-usage.json"
export ACCOUNT_DATABASE_URL="postgresql://tt_accounts:$acct@127.0.0.1:55441/postgres"
unset PGPASSWORD PGUSER
export DATABASE_URL="postgresql://visitor:$pass@127.0.0.1:55441/postgres"
export TT_PORTFOLIO=true CLASSROOM_DEMO_ENABLED=true
export SESSION_SECRET=$(node -p "require('crypto').randomBytes(48).toString('hex')")
export PUBLIC_ORIGIN=${PUBLIC_ORIGIN:-http://127.0.0.1:5181}
node qa/launch.mjs &
pid=$!
wait "$pid"
