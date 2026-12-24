#!/bin/sh
# Creates the API's database login on staging, or sets a new password on it. Run once on the VPS
# after the first migration (migration 0003 creates the app role), from the repo checkout:
#   sh infra/staging/create-api-login.sh
# It asks for the password, which must be the one in DATABASE_URL in infra/staging/.env.api. The
# password travels only in the environment (never in a command's arguments, which `ps` shows) and
# reaches psql through \getenv.
set -eu

compose_file="$(dirname "$0")/compose.yml"

if [ -z "${UPLINK_API_DB_PASSWORD:-}" ]; then
  if [ ! -t 0 ]; then
    echo 'Run this in a terminal, or set UPLINK_API_DB_PASSWORD.' >&2
    exit 1
  fi
  printf 'Password for uplink_staging_api: ' >&2
  stty -echo
  trap 'stty echo' EXIT
  read -r UPLINK_API_DB_PASSWORD
  stty echo
  printf '\n' >&2
fi
if [ -z "$UPLINK_API_DB_PASSWORD" ]; then
  echo 'No password given.' >&2
  exit 1
fi
export UPLINK_API_DB_PASSWORD

docker compose -f "$compose_file" exec -T -u postgres -e UPLINK_API_DB_PASSWORD postgres \
  psql -X -v ON_ERROR_STOP=1 -U uplink -d uplink_staging \
  -v login=uplink_staging_api -v app_role=uplink_staging_app <<'SQL'
\getenv password UPLINK_API_DB_PASSWORD
select not exists (select from pg_roles where rolname = :'login') as create_login \gset
\if :create_login
  create role :"login" login password :'password' in role :"app_role";
\else
  alter role :"login" with login password :'password';
\endif
SQL
echo 'The API login uplink_staging_api is ready.'
