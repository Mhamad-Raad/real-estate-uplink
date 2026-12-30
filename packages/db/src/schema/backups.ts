import { boolean, index, pgTable } from 'drizzle-orm/pg-core';
import { at, id } from './columns.ts';

/**
 * One row per nightly backup, good or failed, written by the server's backup script
 * (infra/staging/backup.sh) as the owner. The API's login may only read it, so the watch on
 * backups cannot be talked into thinking one was made.
 */
export const backupRuns = pgTable(
  'backup_runs',
  {
    id: id(),
    startedAt: at().notNull(),
    finishedAt: at().notNull().defaultNow(),
    succeeded: boolean().notNull(),
  },
  (t) => [index().on(t.succeeded, t.finishedAt)],
);
