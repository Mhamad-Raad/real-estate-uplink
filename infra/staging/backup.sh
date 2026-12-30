#!/bin/sh
# Takes a full backup of the staging database and writes the result into its `backup_runs` table.
# The worker emails the owners when a run failed or none succeeded for 26 hours. Run by backup.cron
# every night; by hand for the first backup, after the first migration (which makes the table):
#   sh infra/staging/backup.sh
set -eu

compose_file="${UPLINK_COMPOSE_FILE:-$(dirname "$0")/compose.yml}"
in_postgres() {
  docker compose -f "$compose_file" exec -T -u postgres "$@"
}

started_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
succeeded=true
in_postgres postgres pgbackrest --stanza=uplink --type=full backup </dev/null || succeeded=false

# In the container, so the login and the database are the ones it was set up with.
# shellcheck disable=SC2016
if ! in_postgres postgres sh -c \
  'exec psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"' \
  psql -v started_at="$started_at" -v succeeded="$succeeded" <<'SQL'
insert into backup_runs (started_at, succeeded) values (:'started_at', :'succeeded');
SQL
then
  echo "The result (succeeded: $succeeded) could not be written down." >&2
  exit 1
fi

if [ "$succeeded" = false ]; then
  echo 'The backup failed.' >&2
  exit 1
fi
