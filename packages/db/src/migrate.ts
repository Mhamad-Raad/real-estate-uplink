import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../migrations', import.meta.url));

// Any fixed number works; it only has to be the same for every process that migrates.
const MIGRATION_LOCK = 724_310_002;

/**
 * Applies every pending migration, all in one transaction. A session lock makes a second process
 * (another container starting at the same time) wait instead of applying the same migration twice.
 */
export const migrateDatabase = async (url: string) => {
  const client = new pg.Client({ connectionString: url, application_name: 'uplink-migrate' });
  await client.connect();
  try {
    await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK]);
    // A schema change waits at most this long for a table lock, instead of queueing every query
    // on that table behind it while it waits.
    await client.query("set lock_timeout = '5s'");
    await migrate(drizzle({ client, casing: 'snake_case' }), {
      migrationsFolder: MIGRATIONS_FOLDER,
    });
  } finally {
    await client.end();
  }
};
