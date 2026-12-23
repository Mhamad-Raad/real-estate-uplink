-- The API logs in as a member of the app role, named after the database (`uplink_app` for the
-- database `uplink`, `uplink_staging_app` for `uplink_staging`). Roles are shared by every
-- database on a server, so one name per database keeps staging and production apart: each app
-- role may connect to its own database only.
--
-- The app role reads and writes rows but owns nothing: it cannot change the schema, drop or
-- disable the audit trigger, or change or remove audit rows. Migrations run as the owner
-- (DATABASE_MIGRATION_URL), always the same role, so the default privileges below cover every
-- table later migrations add.
DO $$
DECLARE
  app_role text := current_database() || '_app';
  existing record;
BEGIN
  SELECT rolsuper, rolbypassrls, rolcanlogin INTO existing FROM pg_roles WHERE rolname = app_role;
  IF NOT FOUND THEN
    EXECUTE format(
      'CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
      app_role
    );
  ELSIF existing.rolsuper OR existing.rolbypassrls OR existing.rolcanlogin THEN
    RAISE EXCEPTION 'Role % must be a group role without login, superuser or bypassrls', app_role;
  END IF;

  EXECUTE format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), app_role);
  REVOKE CREATE ON SCHEMA public FROM PUBLIC;
  EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', app_role);

  EXECUTE format(
    'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I',
    app_role
  );
  EXECUTE format('REVOKE UPDATE, DELETE ON audit_log FROM %I', app_role);
  EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON spatial_ref_sys FROM %I', app_role);
  EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', app_role);

  EXECUTE format(
    'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I',
    app_role
  );
  EXECUTE format(
    'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO %I',
    app_role
  );
END
$$;
