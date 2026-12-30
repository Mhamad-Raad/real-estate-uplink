/** What the database knows about its own backups. */
export type BackupFacts = {
  readonly lastGoodAt: Date | null;
  readonly lastFailedAt: Date | null;
  /** The change log (WAL) Postgres sends to the backup storage all day, between two backups. */
  readonly wal: {
    readonly isOn: boolean;
    readonly lastArchivedAt: Date | null;
    readonly lastFailedAt: Date | null;
  };
};

/**
 * `failed`: the newest run failed. `late`: no good backup for too long, or never, whatever the
 * reason (a run that never started leaves no trace of its own). `changesNotSaved`: the change log
 * does not reach the storage.
 */
export type BackupProblem = 'failed' | 'late' | 'changesNotSaved';

const HOUR_MS = 3_600_000;
/** A nightly backup plus two hours of slack. */
const MAX_BACKUP_AGE_MS = 26 * HOUR_MS;
/** Postgres repeats a failed send after a minute, so one failed try is not a problem yet. */
const WAL_GRACE_MS = 5 * 60_000;

const isAfter = (a: Date, b: Date | null) => b === null || a.getTime() > b.getTime();

const isOlderThan = (date: Date | null, ageMs: number, now: Date) =>
  date === null || now.getTime() - date.getTime() > ageMs;

const isWalFailing = ({ isOn, lastArchivedAt, lastFailedAt }: BackupFacts['wal'], now: Date) =>
  !isOn ||
  (lastFailedAt !== null &&
    isAfter(lastFailedAt, lastArchivedAt) &&
    isOlderThan(lastArchivedAt, WAL_GRACE_MS, now));

export const backupProblems = (facts: BackupFacts, now: Date): BackupProblem[] => {
  const problems: BackupProblem[] = [];
  if (facts.lastFailedAt !== null && isAfter(facts.lastFailedAt, facts.lastGoodAt)) {
    problems.push('failed');
  }
  if (isOlderThan(facts.lastGoodAt, MAX_BACKUP_AGE_MS, now)) problems.push('late');
  if (isWalFailing(facts.wal, now)) problems.push('changesNotSaved');
  return problems;
};
