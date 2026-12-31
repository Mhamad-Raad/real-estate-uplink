import { describe, expect, it } from 'vitest';
import {
  type BackupFacts,
  type BackupProblem,
  NOTHING_SEEN,
  observeBackups,
  type WatchState,
} from './backup-watch.ts';

const start = new Date('2026-12-30T12:00:00Z').getTime();
/** Minutes from the start of the test's day. */
const at = (minutes: number) => new Date(start + minutes * 60_000);
const healthy: BackupFacts = {
  lastGood: { startedAt: at(-660), finishedAt: at(-655) },
  lastFailedAt: null,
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
    expect(day.see(0, { lastFailedAt: at(0) })).toEqual(['failed']);
    expect(day.see(10, { lastFailedAt: at(0), ...good(5) })).toEqual([]);
  });

  it('remembers since when a problem is open, and starts anew when it returns', () => {
    const day = watching();
    day.see(0, { lastFailedAt: at(0) });
    day.see(1, { lastFailedAt: at(0) });
    expect(day.state().open.get('failed')).toEqual(at(0));
    day.see(3, { lastFailedAt: at(0), ...good(1) });
    day.see(5, { lastFailedAt: at(5), ...good(1) });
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

  it('ignores an older look that comes in late, from a second worker', () => {
    const day = watching();
    day.see(5, { lastFailedAt: null });
    expect(day.see(4, { lastFailedAt: at(4) })).toEqual([]);
    expect(day.state().checkedAt).toEqual(at(5));
  });
});
