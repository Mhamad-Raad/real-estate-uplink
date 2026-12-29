import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { installJobQueue } from './job-queue.ts';

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../migrations', import.meta.url));

// Any fixed number works; it only has to be the same for every process that migrates.
const MIGRATION_LOCK = 724_310_002;
const LOCK_WAIT_MS = 60_000;
const LOCK_RETRY_MS = 500;

/** Takes the migration lock, waiting for another process to finish, but not forever. */
const takeLock = async (client: pg.Client) => {
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    const { rows } = await client.query<{ locked: boolean }>(
      'select pg_try_advisory_lock($1) as locked',
      [MIGRATION_LOCK],
    );
    if (rows[0]?.locked === true) return;
    if (Date.now() >= deadline) {
      throw new Error('Another process held the migration lock for over a minute.');
    }
    await sleep(LOCK_RETRY_MS);
  }
};

/**
 * Applies every pending migration, all in one transaction, then installs or upgrades the job
 * queue's own schema. A session lock makes a second process (another container starting at the
 * same time) wait instead of applying the same migration twice; pg-boss takes its own lock.
 */
export const migrateDatabase = async (url: string) => {
  const client = new pg.Client({
    connectionString: url,
    application_name: 'uplink-migrate',
    connectionTimeoutMillis: 10_000,
  });
  await client.connect();
  try {
    await takeLock(client);
    // A schema change waits at most this long for a table lock, instead of queueing every query
    // on that table behind it while it waits.
    await client.query("set lock_timeout = '5s'");
    await migrate(drizzle({ client, casing: 'snake_case' }), {
      migrationsFolder: MIGRATIONS_FOLDER,
    });
  } finally {
    await client.end();
  }
  await installJobQueue(url);
};
