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
    // In the order they were written: a wrong clock can date a run into the future.
    const [newest] = await db
      .select({ succeeded: backupRuns.succeeded })
      .from(backupRuns)
      .orderBy(desc(backupRuns.id))
      .limit(1);
    const [lastGood] = await db
      .select({ startedAt: backupRuns.startedAt, finishedAt: backupRuns.finishedAt })
      .from(backupRuns)
      .where(eq(backupRuns.succeeded, true))
      .orderBy(desc(backupRuns.id))
      .limit(1);
    const archiver = await db.execute<ArchiverRow>(sql`
      select current_setting('archive_mode') <> 'off' as is_on,
        (extract(epoch from last_archived_time) * 1000)::float8 as last_archived_ms,
        (extract(epoch from last_failed_time) * 1000)::float8 as last_failed_ms
      from pg_stat_archiver`);
    const [wal] = archiver.rows;
    if (wal === undefined) throw new Error('pg_stat_archiver returned no row');
    return {
      lastGood: lastGood ?? null,
      didNewestFail: newest?.succeeded === false,
      wal: {
        isOn: wal.is_on,
        lastArchivedAt: toDate(wal.last_archived_ms),
        lastFailedAt: toDate(wal.last_failed_ms),
      },
    };
  },
});
