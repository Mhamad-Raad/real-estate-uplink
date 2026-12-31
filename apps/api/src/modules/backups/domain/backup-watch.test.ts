import { describe, expect, it } from 'vitest';
import {
  type BackupFacts,
  type BackupProblem,
  isAllWell,
  NOTHING_SEEN,
  observeBackups,
  type WatchState,
} from './backup-watch.ts';

const start = new Date('2026-12-30T12:00:00Z').getTime();
/** Minutes from the start of the test's day. */
const at = (minutes: number) => new Date(start + minutes * 60_000);
const healthy: BackupFacts = {
  lastGood: { startedAt: at(-660), finishedAt: at(-655) },
  didNewestFail: false,
  wal: { isOn: true, lastArchivedAt: at(-1), lastFailedAt: null },
};
const openIn = (state: WatchState) => [...state.open.keys()];

/** Follows one server minute by minute, as the worker does. */
const watching = () => {
  let state = NOTHING_SEEN;
  return {
    see: (minute: number, facts: Partial<BackupFacts> = {}): BackupProblem[] => {
      state = observeBackups(state, { ...healthy, ...facts }, at(minute));
      return openIn(state);
    },
    state: () => state,
  };
};
const wal = (archived: number | null, failed: number | null) => ({
  wal: {
    isOn: true,
    lastArchivedAt: archived === null ? null : at(archived),
    lastFailedAt: failed === null ? null : at(failed),
  },
});
const good = (minute: number) => ({
  lastGood: { startedAt: at(minute), finishedAt: at(minute + 1) },
});

describe('the nightly backup', () => {
  it('has no problem after a good night', () => {
    expect(watching().see(0)).toEqual([]);
  });

  it('is late when it never ran, or for more than 26 hours', () => {
    expect(watching().see(0, { lastGood: null })).toEqual(['late']);
    const finished = (hours: number) => ({
      lastGood: { startedAt: at(-hours * 60 - 5), finishedAt: at(-hours * 60) },
    });
    expect(watching().see(0, finished(26))).toEqual([]);
    expect(watching().see(0, finished(26.01))).toEqual(['late']);
  });

  it('reports a failed run at once, until a later one succeeds', () => {
    const day = watching();
    expect(day.see(0, { didNewestFail: true })).toEqual(['failed']);
    expect(day.see(10, good(5))).toEqual([]);
  });

  it('remembers since when a problem is open, and starts anew when it returns', () => {
    const day = watching();
    day.see(0, { didNewestFail: true });
    day.see(1, { didNewestFail: true });
    expect(day.state().open.get('failed')).toEqual(at(0));
    day.see(3, good(1));
    day.see(5, { didNewestFail: true });
    expect(day.state().open.get('failed')).toEqual(at(5));
  });
});

describe('changes on their way to the storage', () => {
  it('forgives one failed push, also after a quiet time', () => {
    const day = watching();
    day.see(0, wal(-300, null));
    expect(day.see(1, wal(-300, 0.5))).toEqual([]);
    expect(day.see(2, wal(1.5, 0.5))).toEqual([]);
    expect(day.see(60, wal(59, 0.5))).toEqual([]);
  });

  it('forgives an old failure it finds when it looks for the first time', () => {
    expect(watching().see(0, wal(-300, -1))).toEqual([]);
    expect(watching().see(0, wal(-1, -300))).toEqual([]);
  });

  it('counts five minutes from the first failure', () => {
    const day = watching();
    day.see(0, wal(-1, null));
    for (const minute of [1, 2, 3, 4, 5]) expect(day.see(minute, wal(-1, minute))).toEqual([]);
    expect(day.see(6, wal(-1, 5.5))).toEqual(['changesNotSaved']);
  });

  it('starts counting again after a push that worked in between', () => {
    const day = watching();
    day.see(0, wal(-1, null));
    for (const minute of [1, 2, 3, 4]) day.see(minute, wal(-1, minute));
    expect(day.see(6, wal(4.5, 5.5))).toEqual([]);
    expect(day.see(8, wal(4.5, 8))).toEqual([]);
    expect(day.see(10, wal(4.5, 9.9))).toEqual(['changesNotSaved']);
  });

  it('stays open after a success, which can be changes thrown away, until a new full backup', () => {
    const day = watching();
    day.see(0, wal(-1, null));
    for (let minute = 1; minute <= 240; minute += 1) day.see(minute, wal(-1, minute));
    // The queue is full: pgBackRest throws the changes away and says that all went well.
    expect(day.see(241, wal(240.5, 240))).toEqual(['changesNotSaved']);
    // Storage still down, then back.
    expect(day.see(243, wal(240.5, 242))).toEqual(['changesNotSaved']);
    expect(day.see(300, wal(299, 298))).toEqual(['changesNotSaved']);
    // A backup that was already running at the last failure does not count.
    expect(day.see(301, { ...wal(300, 298), ...good(297) })).toEqual(['changesNotSaved']);
    expect(day.see(310, { ...wal(309, 298), ...good(302) })).toEqual([]);
  });

  it('stays open after a new full backup while pushes still fail', () => {
    const day = watching();
    day.see(0, wal(-1, null));
    for (let minute = 1; minute <= 9; minute += 1) day.see(minute, wal(-1, minute));
    expect(day.see(10, { ...wal(-1, 10), ...good(8) })).toEqual(['changesNotSaved']);
  });

  it('sees an outage that began and ended while nobody was watching', () => {
    const day = watching();
    day.see(0, wal(-1, null));
    expect(day.see(300, wal(299, 298))).toEqual(['changesNotSaved']);
  });

  it('keeps an outage open when a restart of Postgres clears its counters', () => {
    const day = watching();
    day.see(0, wal(-1, null));
    for (let minute = 1; minute <= 9; minute += 1) day.see(minute, wal(-1, minute));
    expect(day.see(10, wal(null, null))).toEqual(['changesNotSaved']);
  });

  it('reports sending that is turned off, after five minutes', () => {
    const day = watching();
    const off = { wal: { isOn: false, lastArchivedAt: null, lastFailedAt: null } };
    expect(day.see(0, off)).toEqual([]);
    expect(day.see(6, off)).toEqual(['changesNotSaved']);
  });

  it('sees changes thrown away while nobody was watching', () => {
    const day = watching();
    day.see(0, wal(-1, null));
    // Thrown away at 240.5, one more failed push at 242, storage back at 245.
    expect(day.see(243, wal(240.5, 242))).toEqual(['changesNotSaved']);
    expect(day.see(246, wal(245, 242))).toEqual(['changesNotSaved']);
    expect(day.see(260, { ...wal(259, 242), ...good(250) })).toEqual([]);
  });
});

describe('a clock that was wrong', () => {
  const MONTH = 30 * 24 * 60;

  it('ignores an older look that comes in a little late, from a second worker', () => {
    const day = watching();
    day.see(5);
    expect(day.see(4, { didNewestFail: true })).toEqual([]);
    expect(day.state().checkedAt).toEqual(at(5));
  });

  it('goes on after a look far ahead, once the clock is right again', () => {
    const day = watching();
    day.see(0);
    day.see(MONTH);
    expect(day.see(2, { didNewestFail: true })).toEqual(['failed']);
    expect(day.state().checkedAt).toEqual(at(2));
  });

  it('is not all well when the last look lies ahead, but for a small difference', () => {
    const day = watching();
    day.see(0);
    expect(isAllWell(day.state(), at(-1))).toBe(true);
    expect(isAllWell(day.state(), at(-3))).toBe(false);
  });

  it('does not take a backup dated ahead for a fresh one', () => {
    expect(watching().see(0, good(MONTH))).toEqual(['late']);
  });

  it('keeps a push problem open when the clock is put right, and lets a new backup close it', () => {
    const day = watching();
    day.see(0, wal(-1, null));
    for (let minute = 1; minute <= 9; minute += 1) day.see(minute, wal(-1, minute));
    day.see(MONTH, wal(-1, MONTH));
    const right = { ...wal(11, MONTH), ...good(-660) };
    expect(day.see(12, right)).toEqual(['changesNotSaved']);
    expect(day.see(20, { ...wal(19, MONTH), ...good(15) })).toEqual([]);
  });

  it('still sees pushes fail when the last success is dated ahead', () => {
    const day = watching();
    day.see(0, wal(MONTH, null));
    for (const minute of [1, 2, 3, 4, 5]) day.see(minute, wal(MONTH, minute));
    expect(day.see(7, wal(MONTH, 6.5))).toEqual(['changesNotSaved']);
  });
});
