import pg from 'pg';
import { PgBoss } from 'pg-boss';

/** The schema pg-boss keeps its queue tables in, apart from ours. */
export const JOB_QUEUE_SCHEMA = 'pgboss';

const STOP_TIMEOUT_MS = 120_000;

/**
 * What the app role may do in the queue schema, as pg-boss documents for a runtime role: read and
 * write jobs and queues, touch only the four timestamp columns of `version`, and never write the
 * `bam` table (its stored commands would run with the privileges of whoever runs them). Nobody
 * but the owner may create objects there.
 */
const GRANTS = `
DO $$
DECLARE
  app_role text := current_database() || '_app';
BEGIN
  REVOKE ALL ON SCHEMA ${JOB_QUEUE_SCHEMA} FROM PUBLIC;
  EXECUTE format('GRANT USAGE ON SCHEMA ${JOB_QUEUE_SCHEMA} TO %I', app_role);
  EXECUTE format(
    'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${JOB_QUEUE_SCHEMA} TO %I',
    app_role
  );
  EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON ${JOB_QUEUE_SCHEMA}.bam FROM %I', app_role);
  EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON ${JOB_QUEUE_SCHEMA}.version FROM %I', app_role);
  EXECUTE format(
    'GRANT UPDATE (cron_on, flow_on, reindex_on, monitor_backoff_on) ON ${JOB_QUEUE_SCHEMA}.version TO %I',
    app_role
  );
END
$$;`;

/**
 * Installs the job queue's schema, or brings it to the version of the installed pg-boss, as the
 * owner, then grants the app role what it needs at run time. The API and the worker start pg-boss
 * with `migrate: false`, so they never change the schema. Safe to run again.
 */
export const installJobQueue = async (url: string) => {
  const boss = new PgBoss({
    connectionString: url,
    schema: JOB_QUEUE_SCHEMA,
    application_name: 'uplink-migrate-queue',
    max: 2,
    migrate: true,
    supervise: false,
    schedule: false,
  });
  // An emitter with no `error` listener throws from wherever it emits; keep the first one instead.
  let failure: Error | undefined;
  boss.on('error', (error) => {
    failure ??= error;
  });
  await boss.start();
  await boss.stop({ graceful: true, timeout: STOP_TIMEOUT_MS });
  if (failure !== undefined) throw failure;
  const client = new pg.Client({ connectionString: url, application_name: 'uplink-migrate' });
  await client.connect();
  try {
    await client.query(GRANTS);
  } finally {
    await client.end();
  }
};
