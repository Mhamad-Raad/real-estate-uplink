import { describe, expect, it } from 'vitest';
import { nextPause, pauseExpiresAt, pauseState, PAUSES_BEFORE_RESET } from './pause-policy.ts';
import type { PauseKind, SecretLimit } from './sign-in-limits.ts';

const QUARTER_HOUR = 15 * 60;
const DAY = 24 * 60 * 60;
const limitOf = (pause: PauseKind): SecretLimit => ({
  name: 'test',
  limit: 5,
  windowSeconds: QUARTER_HOUR,
  pause,
});
const start = new Date('2026-12-23T10:00:00Z');
const later = (seconds: number) => new Date(start.getTime() + seconds * 1000);
const lengthOf = (pause: { lockedUntil: Date }, from: Date) =>
  (pause.lockedUntil.getTime() - from.getTime()) / 1000;

/** `count` pauses in a row, each taken as the one before ends. */
const pausesInARow = (limit: SecretLimit, count: number) => {
  const pauses = [nextPause(limit, null, start)];
  for (let index = 1; index < count; index += 1) {
    const previous = pauses[index - 1];
    if (previous === undefined) throw new Error('No pause');
    pauses.push(nextPause(limit, previous, previous.lockedUntil));
  }
  return pauses;
};

/** How long each pause in a row lasted, from the end of the one before. */
const lengthsOf = (pauses: readonly { lockedUntil: Date }[]) => {
  const starts = [start, ...pauses.map((pause) => pause.lockedUntil)];
  return pauses.map((pause, index) => lengthOf(pause, starts[index] ?? start));
};

describe('nextPause', () => {
  it('doubles each pause in a day, up to one day', () => {
    const lengths = lengthsOf(pausesInARow(limitOf('growing'), 9));
    expect(lengths.slice(0, 4)).toEqual([900, 1800, 3600, 7200]);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(DAY);
  });

  it('caps a pause at one day', () => {
    const previous = { locks: 12, firstLockedAt: start, lockedUntil: start, untilReset: false };
    expect(lengthOf(nextPause(limitOf('growing'), previous, later(60)), later(60))).toBe(DAY);
  });

  it('keeps a fixed pause at one window, however often', () => {
    const pauses = pausesInARow(limitOf('fixed'), 5);
    expect(pauses.map((pause) => pause.locks)).toEqual([1, 2, 3, 4, 5]);
    expect(lengthsOf(pauses)).toEqual(Array(5).fill(QUARTER_HOUR));
    expect(pauses.some((pause) => pause.untilReset)).toBe(false);
  });

  it('starts over a day after the first pause', () => {
    const previous = { locks: 4, firstLockedAt: start, lockedUntil: later(60), untilReset: false };
    const next = nextPause(limitOf('growing'), previous, later(DAY));
    expect(next).toMatchObject({ locks: 1, firstLockedAt: later(DAY) });
    expect(lengthOf(next, later(DAY))).toBe(QUARTER_HOUR);
  });

  it('holds until a reset from the third pause in a day, for untilReset only', () => {
    const untilReset = pausesInARow(limitOf('untilReset'), PAUSES_BEFORE_RESET);
    expect(untilReset.map((pause) => pause.untilReset)).toEqual([false, false, true]);
    const growing = pausesInARow(limitOf('growing'), PAUSES_BEFORE_RESET);
    expect(growing.some((pause) => pause.untilReset)).toBe(false);
  });
});

describe('pauseState', () => {
  it('is open with no pause or once it ended, paused before, and locked until a reset', () => {
    const pause = nextPause(limitOf('growing'), null, start);
    expect(pauseState(null, start)).toEqual({ kind: 'open' });
    expect(pauseState(pause, later(1))).toEqual({ kind: 'paused', seconds: 899 });
    expect(pauseState(pause, later(QUARTER_HOUR))).toEqual({ kind: 'open' });
    expect(pauseState({ ...pause, untilReset: true }, later(DAY * 2))).toEqual({
      kind: 'untilReset',
    });
  });
});

describe('pauseExpiresAt', () => {
  it('keeps a pause for the day it counts in, or longer while it lasts', () => {
    const short = nextPause(limitOf('growing'), null, start);
    expect(pauseExpiresAt(short)).toEqual(later(DAY));
    const long = {
      locks: 9,
      firstLockedAt: start,
      lockedUntil: later(DAY + 60),
      untilReset: false,
    };
    expect(pauseExpiresAt(long)).toEqual(later(DAY + 60));
  });

  it('keeps a pause that waits for a reset for 30 days', () => {
    const locked = { locks: 3, firstLockedAt: start, lockedUntil: later(60), untilReset: true };
    expect(pauseExpiresAt(locked)).toEqual(later(30 * DAY));
  });
});
