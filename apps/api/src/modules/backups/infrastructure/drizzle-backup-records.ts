import { backupRuns, type Database } from '@uplink/db';
import { max, sql } from 'drizzle-orm';
import type { BackupRecords } from '../application/ports.ts';

type ArchiverRow = {
  readonly is_on: boolean;
  readonly last_archived_ms: number | null;
  readonly last_failed_ms: number | null;
};

const toDate = (ms: number | null) => (ms === null ? null : new Date(ms));

/** The runs the backup script wrote down, and Postgres's own count of what it sent. */
export const createDrizzleBackupRecords = (db: Database): BackupRecords => ({
  read: async () => {
    const runs = await db
      .select({ succeeded: backupRuns.succeeded, at: max(backupRuns.finishedAt) })
      .from(backupRuns)
      .groupBy(backupRuns.succeeded);
    const newest = (succeeded: boolean) =>
      runs.find((run) => run.succeeded === succeeded)?.at ?? null;
    const archiver = await db.execute<ArchiverRow>(sql`
      select current_setting('archive_mode') <> 'off' as is_on,
        (extract(epoch from last_archived_time) * 1000)::float8 as last_archived_ms,
        (extract(epoch from last_failed_time) * 1000)::float8 as last_failed_ms
      from pg_stat_archiver`);
    const [wal] = archiver.rows;
    if (wal === undefined) throw new Error('pg_stat_archiver returned no row');
    return {
      lastGoodAt: newest(true),
      lastFailedAt: newest(false),
      wal: {
        isOn: wal.is_on,
        lastArchivedAt: toDate(wal.last_archived_ms),
        lastFailedAt: toDate(wal.last_failed_ms),
      },
    };
  },
});
