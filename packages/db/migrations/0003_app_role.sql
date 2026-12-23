-- The API logs in as a member of uplink_app. It reads and writes rows but owns nothing, so it
-- cannot change the schema, drop or disable the audit trigger, or change or remove audit rows.
-- Migrations run as the owner (DATABASE_MIGRATION_URL), always the same role, so the default
-- privileges below cover every table later migrations add.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'uplink_app') THEN
    CREATE ROLE uplink_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO uplink_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO uplink_app;
--> statement-breakpoint
REVOKE UPDATE, DELETE ON audit_log FROM uplink_app;
--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE ON spatial_ref_sys FROM uplink_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO uplink_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO uplink_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO uplink_app;
