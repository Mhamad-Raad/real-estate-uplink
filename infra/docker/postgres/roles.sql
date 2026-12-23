-- Runs once, when the local database volume is first created (reset with `pnpm db:down -v`).
-- The API logs in as uplink_api, a member of uplink_app; migrations run as uplink, the owner.
-- The uplink_app privileges come from migration 0003. Local-only password.
CREATE ROLE uplink_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE uplink_api LOGIN PASSWORD 'uplink-api-local' IN ROLE uplink_app;
