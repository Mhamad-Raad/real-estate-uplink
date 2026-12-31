/** What the database knows about its own backups at one moment. */
export type BackupFacts = {
  readonly lastGood: { readonly startedAt: Date; readonly finishedAt: Date } | null;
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
 * did not reach the storage for a while, and no full backup was made since.
 */
export const BACKUP_PROBLEMS = ['failed', 'late', 'changesNotSaved'] as const;
export type BackupProblem = (typeof BACKUP_PROBLEMS)[number];

/** The problems open now, each with the moment it was found. */
export type OpenProblems = ReadonlyMap<BackupProblem, Date>;

type WalWatch = {
  /** When pushes began to fail, while they do. */
  readonly failingSince: Date | null;
  readonly lastFailedAt: Date | null;
};

/** What one owner was told, and the emails to them that failed since. */
export type Told = {
  readonly problems: OpenProblems;
  readonly at: Date | null;
  readonly attempts: number;
  readonly retryAt: Date | null;
};

/** What the watch remembers from one look to the next, kept in the database. */
export type WatchState = {
  readonly checkedAt: Date | null;
  readonly wal: WalWatch;
  readonly open: OpenProblems;
  readonly told: ReadonlyMap<string, Told>;
};

export const NOTHING_SEEN: WatchState = {
  checkedAt: null,
  wal: { failingSince: null, lastFailedAt: null },
  open: new Map(),
  told: new Map(),
};

const MINUTE_MS = 60_000;
/** A nightly backup plus two hours of slack. */
const MAX_BACKUP_AGE_MS = 26 * 60 * MINUTE_MS;
/** Postgres repeats a failed push after a minute, so a few failed ones are not a problem yet. */
const WAL_GRACE_MS = 5 * MINUTE_MS;

/** Whether `a` is a known moment after `b`. Nothing comes before everything. */
const isAfter = (a: Date | null, b: Date | null) =>
  a !== null && (b === null || a.getTime() > b.getTime());

const isLongerThan = (from: Date, to: Date, ms: number) => to.getTime() - from.getTime() > ms;

const later = (a: Date | null, b: Date | null) => (isAfter(a, b) ? a : b);

/**
 * Follows the pushes. `wasLong` is true once they failed for longer than the grace, also when that
 * happened, and ended, between two looks: only the last failure and success are known, so the
 * outage is taken to have begun right after the last moment it surely had not.
 */
const followWal = (
  before: WatchState,
  { isOn, lastArchivedAt, lastFailedAt }: BackupFacts['wal'],
  now: Date,
): { wal: WalWatch; wasLong: boolean } => {
  const failedAt = isOn ? lastFailedAt : now;
  const isNew = isAfter(failedAt, before.wal.lastFailedAt);
  const last = isNew ? failedAt : before.wal.lastFailedAt;
  const workedSince =
    isAfter(lastArchivedAt, before.wal.lastFailedAt) &&
    (!isNew || isAfter(failedAt, lastArchivedAt));
  let since = workedSince ? null : before.wal.failingSince;
  if (isNew && since === null) {
    const lastFine = isAfter(failedAt, lastArchivedAt)
      ? later(lastArchivedAt, before.checkedAt)
      : before.checkedAt;
    since = before.checkedAt === null || !isAfter(failedAt, lastFine) ? failedAt : lastFine;
  }
  const wasLong = since !== null && last !== null && isLongerThan(since, last, WAL_GRACE_MS);
  const isOver = isAfter(lastArchivedAt, last);
  return { wal: { failingSince: isOver ? null : since, lastFailedAt: last }, wasLong };
};

/**
 * A push that works again proves nothing after a long outage: past its queue limit pgBackRest
 * throws the waiting changes away and reports success. Only a full backup begun after the last
 * failure makes everything restorable again.
 */
const areChangesUnsaved = (
  before: WatchState,
  { lastGood }: BackupFacts,
  { wal, wasLong }: ReturnType<typeof followWal>,
) => {
  const isCovered = lastGood !== null && isAfter(lastGood.startedAt, wal.lastFailedAt);
  return (
    (wasLong || before.open.has('changesNotSaved')) && (wal.failingSince !== null || !isCovered)
  );
};

/** One look at the backups: what is open now, and what to remember for the next look. */
export const observeBackups = (before: WatchState, facts: BackupFacts, now: Date): WatchState => {
  // Another worker already looked at something newer.
  if (before.checkedAt !== null && !isAfter(now, before.checkedAt)) return before;
  const followed = followWal(before, facts.wal, now);
  const { lastGood, lastFailedAt } = facts;
  const isOpen: Readonly<Record<BackupProblem, boolean>> = {
    failed: isAfter(lastFailedAt, lastGood?.finishedAt ?? null),
    late: lastGood === null || isLongerThan(lastGood.finishedAt, now, MAX_BACKUP_AGE_MS),
    changesNotSaved: areChangesUnsaved(before, facts, followed),
  };
  const open = new Map(
    BACKUP_PROBLEMS.filter((problem) => isOpen[problem]).map((problem) => [
      problem,
      before.open.get(problem) ?? now,
    ]),
  );
  return { ...before, checkedAt: now, wal: followed.wal, open };
};

/** Longer than a deploy, far shorter than a night. */
const MAX_SILENCE_MS = 10 * MINUTE_MS;

/** Fine only when the watch looked lately and found nothing: a stopped watch is a problem too. */
export const isAllWell = ({ checkedAt, open }: WatchState, now: Date) =>
  checkedAt !== null && !isLongerThan(checkedAt, now, MAX_SILENCE_MS) && open.size === 0;
