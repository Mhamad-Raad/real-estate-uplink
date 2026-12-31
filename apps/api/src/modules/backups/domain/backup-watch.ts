import { isAhead, notAhead } from './clock.ts';

/** What the database knows about its own backups at one moment. */
export type BackupFacts = {
  readonly lastGood: { readonly startedAt: Date; readonly finishedAt: Date } | null;
  readonly didNewestFail: boolean;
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

/**
 * The problems open now, each with the moment it was found. That moment tells one opening from the
 * next; nothing is measured from it, so it stays as it is even when the clock was wrong.
 */
export type OpenProblems = ReadonlyMap<BackupProblem, Date>;

type WalWatch = {
  /** When pushes began to fail, while they do. */
  readonly failingSince: Date | null;
  readonly lastFailedAt: Date | null;
};

/** What one owner was told, and the emails to them since that failed or are on their way. */
export type Told = {
  readonly problems: OpenProblems;
  readonly at: Date | null;
  readonly attempts: number;
  readonly triedAt: Date | null;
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
 * happened, and ended, between two looks. Only the last failure and success are known, so an
 * outage is taken to have begun right after the last moment it surely had not. A success seen
 * after a long time without a look proves nothing: it can be changes thrown away.
 */
const followWal = (
  before: WatchState,
  { isOn, lastArchivedAt, lastFailedAt }: BackupFacts['wal'],
  now: Date,
): { wal: WalWatch; wasLong: boolean } => {
  const failedAt = isOn ? lastFailedAt : now;
  const isNew = isAfter(failedAt, before.wal.lastFailedAt);
  const last = isNew ? failedAt : before.wal.lastFailedAt;
  const wasAway = before.checkedAt !== null && isLongerThan(before.checkedAt, now, WAL_GRACE_MS);
  const workedSince =
    !wasAway &&
    isAfter(lastArchivedAt, before.wal.lastFailedAt) &&
    (!isNew || isAfter(failedAt, lastArchivedAt));
  let since = workedSince ? null : before.wal.failingSince;
  if (isNew && since === null) {
    const lastFine =
      !wasAway && isAfter(failedAt, lastArchivedAt)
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

/**
 * Times a wrong clock wrote say nothing. Without them a backup is too old rather than fresh, and a
 * push did not arrive: a problem may show too early, never too late.
 */
export const withoutFuture = (facts: BackupFacts, now: Date): BackupFacts => {
  const { lastGood, wal } = facts;
  const known = (date: Date | null) => (isAhead(date, now) ? null : date);
  const isUnknown =
    lastGood !== null && (isAhead(lastGood.startedAt, now) || isAhead(lastGood.finishedAt, now));
  return {
    ...facts,
    lastGood: isUnknown ? null : lastGood,
    wal: {
      isOn: wal.isOn,
      lastArchivedAt: known(wal.lastArchivedAt),
      lastFailedAt: known(wal.lastFailedAt),
    },
  };
};

const bringBack = (state: WatchState, now: Date): WatchState => ({
  ...state,
  checkedAt: notAhead(state.checkedAt, now),
  wal: {
    failingSince: notAhead(state.wal.failingSince, now),
    lastFailedAt: notAhead(state.wal.lastFailedAt, now),
  },
});

/** One look at the backups: what is open now, and what to remember for the next look. */
export const observeBackups = (stored: WatchState, found: BackupFacts, now: Date): WatchState => {
  // Another worker already looked, a moment later. Far ahead is no worker but a wrong clock.
  if (
    stored.checkedAt !== null &&
    !isAfter(now, stored.checkedAt) &&
    !isAhead(stored.checkedAt, now)
  ) {
    return stored;
  }
  const before = bringBack(stored, now);
  const facts = withoutFuture(found, now);
  const followed = followWal(before, facts.wal, now);
  const { lastGood } = facts;
  const isOpen: Readonly<Record<BackupProblem, boolean>> = {
    failed: facts.didNewestFail,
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

/**
 * Fine only when the watch looked lately and found nothing: a stopped watch is a problem too, and
 * so is a last look in the future, which would hide one that stopped.
 */
export const isAllWell = ({ checkedAt, open }: WatchState, now: Date) =>
  checkedAt !== null &&
  !isAhead(checkedAt, now) &&
  !isLongerThan(checkedAt, now, MAX_SILENCE_MS) &&
  open.size === 0;
