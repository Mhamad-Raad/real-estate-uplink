#!/bin/sh
# Asks the staging API whether its backups work, from outside our server (staging-backups.yml):
#   ORIGIN=https://<API host> sh scripts/check-staging-backups.sh
# Passes only on the API's own "ok": a redirect, a parking page or a login page in front of it is
# a failure, even when it answers 200.
set -eu

case "$ORIGIN" in
  https://?*) ;;
  *)
    echo 'STAGING_API_ORIGIN must start with https://' >&2
    exit 1
    ;;
esac

answer=$(mktemp)
trap 'rm -f "$answer"' EXIT
code=$(curl --silent --show-error --fail --proto '=https' --max-time 20 \
  --retry "${RETRIES:-5}" --retry-delay 30 --retry-all-errors \
  --output "$answer" --write-out '%{http_code}' "${ORIGIN%/}/health/backups") || {
  echo "No good answer (last status: $code)." >&2
  exit 1
}
if [ "$code" != 200 ] || ! jq --exit-status 'type == "object" and .status == "ok"' "$answer" >/dev/null 2>&1; then
  echo "This is not our API saying that backups are fine (status: $code)." >&2
  exit 1
fi
echo 'Backups are fine.'
