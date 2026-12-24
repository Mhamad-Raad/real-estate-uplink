# PostgreSQL 18 with PostGIS and pg_trgm (from the PostGIS image), plus pgBackRest for backups.
# Local development and the servers run this one image, so a backup restores the same way anywhere.
# Keep the base the same as POSTGIS_IMAGE in packages/db/src/testing.ts (a test checks).
FROM postgis/postgis:18-3.7@sha256:5444531ee802df86c55f9c9b36f95b1c56b99768278c48105e9e927fe8359a7a

# From the PostgreSQL apt repository the base image already uses.
ARG PGBACKREST_VERSION=2.60.2-1.pgdg13+1
RUN apt-get update \
  && apt-get install -y --no-install-recommends "pgbackrest=${PGBACKREST_VERSION}" \
  && rm -rf /var/lib/apt/lists/*

COPY pgbackrest.conf /etc/pgbackrest/pgbackrest.conf

# Every finished WAL segment goes to the backup repository. A quiet server still closes a segment
# each minute, so a restore loses at most about a minute of writes.
CMD ["postgres", "-c", "archive_mode=on", "-c", "archive_command=pgbackrest --stanza=uplink archive-push %p", "-c", "archive_timeout=60"]
