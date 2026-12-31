import { backupRuns, type Database } from '@uplink/db';
import { desc, eq, sql } from 'drizzle-orm';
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
    const newest = async (succeeded: boolean) => {
      const [run] = await db
        .select({ startedAt: backupRuns.startedAt, finishedAt: backupRuns.finishedAt })
        .from(backupRuns)
        .where(eq(backupRuns.succeeded, succeeded))
        .orderBy(desc(backupRuns.finishedAt))
        .limit(1);
      return run ?? null;
    };
    const lastGood = await newest(true);
    const lastFailed = await newest(false);
    const archiver = await db.execute<ArchiverRow>(sql`
      select current_setting('archive_mode') <> 'off' as is_on,
        (extract(epoch from last_archived_time) * 1000)::float8 as last_archived_ms,
        (extract(epoch from last_failed_time) * 1000)::float8 as last_failed_ms
      from pg_stat_archiver`);
    const [wal] = archiver.rows;
    if (wal === undefined) throw new Error('pg_stat_archiver returned no row');
    return {
      lastGood,
      lastFailedAt: lastFailed?.finishedAt ?? null,
      wal: {
        isOn: wal.is_on,
        lastArchivedAt: toDate(wal.last_archived_ms),
        lastFailedAt: toDate(wal.last_failed_ms),
      },
    };
  },
});
