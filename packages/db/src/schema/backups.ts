import { sql } from 'drizzle-orm';
import { bigint, boolean, check, index, jsonb, pgTable, smallint } from 'drizzle-orm/pg-core';
import { at } from './columns.ts';

/**
 * One row per nightly backup, good or failed, written by the server's backup script
 * (infra/staging/backup.sh) as the owner. The API's login may only read it, so the watch on
 * backups cannot be talked into thinking one was made.
 */
export const backupRuns = pgTable(
  'backup_runs',
  {
    // Counts up, so the newest run is known even when the server's clock was wrong.
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    startedAt: at().notNull(),
    finishedAt: at().notNull().defaultNow(),
    succeeded: boolean().notNull(),
  },
  (t) => [index().on(t.succeeded, t.id)],
);

/**
 * What the worker's watch on the backups remembers: the open problems, since when, and what each
 * owner was told. One row, which it locks while it changes it, so a restart or a second worker
 * neither loses nor repeats an email. The API module that writes it checks its shape.
 */
export const backupWatch = pgTable(
  'backup_watch',
  {
    id: smallint().primaryKey().default(1),
    state: jsonb().notNull(),
  },
  (t) => [check('backup_watch_one_row', sql`${t.id} = 1`)],
);
