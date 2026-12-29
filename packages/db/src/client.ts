import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema/index.ts';

export type Schema = typeof schema;
export type Database = NodePgDatabase<Schema>;

export type DatabaseOptions = {
  readonly url: string;
  readonly maxConnections: number;
  readonly applicationName: string;
  /** Called when a connection fails, idle or in use, for example when the server restarts. */
  readonly onConnectionError: (error: Error) => void;
  /** How long an open transaction may wait between queries before the server ends it. */
  readonly idleInTransactionMs?: number;
};

export type DatabaseHandle = {
  readonly db: Database;
  readonly close: () => Promise<void>;
};

/** One connection pool and its Drizzle client. Property names are camelCase, columns snake_case. */
export const createDatabase = (options: DatabaseOptions): DatabaseHandle => {
  const pool = new pg.Pool({
    connectionString: options.url,
    max: options.maxConnections,
    application_name: options.applicationName,
    // Fail fast instead of letting requests pile up behind a database that does not answer.
    connectionTimeoutMillis: 5_000,
    statement_timeout: 15_000,
    idle_in_transaction_session_timeout: options.idleInTransactionMs ?? 30_000,
  });
  // The pool stops listening to a client while it is in use, and an `error` nobody listens to ends
  // the process: each client keeps its own listener. The pool repeats an idle client's error.
  pool.on('connect', (client) => client.on('error', options.onConnectionError));
  pool.on('error', () => undefined);
  const db = drizzle({ client: pool, schema, casing: 'snake_case' });
  return { db, close: () => pool.end() };
};
