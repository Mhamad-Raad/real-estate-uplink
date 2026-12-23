-- Runs once, when the local database volume is first created (reset with `pnpm db:down -v`).
-- The API logs in as uplink_api, a member of uplink_app, the app role of the database `uplink`;
-- migrations run as uplink, the owner. Migration 0003 gives uplink_app its privileges.
-- Local-only password.
CREATE ROLE uplink_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE uplink_api LOGIN PASSWORD 'uplink-api-local' IN ROLE uplink_app;
