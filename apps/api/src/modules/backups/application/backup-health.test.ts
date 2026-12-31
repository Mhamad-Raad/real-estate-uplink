import { describe, expect, it } from 'vitest';
import { NOTHING_SEEN, type WatchState } from '../domain/backup-watch.ts';
import { createGetBackupHealth } from './backup-health.ts';

const start = new Date('2026-12-30T12:00:00Z').getTime();

const setUp = (read: () => Promise<WatchState | null>) => {
  let reads = 0;
  const clock = { time: start };
  const get = createGetBackupHealth({
    store: {
      read: () => {
        reads += 1;
        return read();
      },
    },
    clock: { now: () => new Date(clock.time) },
    timeoutMs: 20,
    keepMs: 30_000,
  });
  return { get, clock, reads: () => reads };
};
const seen = (minutesAgo: number): WatchState => ({
  ...NOTHING_SEEN,
  checkedAt: new Date(start - minutesAgo * 60_000),
});
const answerFor = (state: WatchState | null) => setUp(() => Promise.resolve(state)).get();

describe('backup health', () => {
  it('is fine when the watch looked lately and found nothing', async () => {
    expect(await answerFor(seen(1))).toEqual({ ok: true });
  });

  it('is a problem when the watch found one, never looked, or went quiet', async () => {
    const late: WatchState = { ...seen(1), open: new Map([['late', new Date(start)]]) };
    expect(await answerFor(late)).toEqual({ ok: false, problems: ['late'] });
    expect(await answerFor(null)).toEqual({ ok: false, problems: [] });
    expect(await answerFor(seen(11))).toEqual({ ok: false, problems: [] });
  });

  it('is a problem when the database fails or does not answer in time', async () => {
    const down = setUp(() => Promise.reject(new Error('connection refused')));
    expect(await down.get()).toMatchObject({ ok: false, error: { message: 'connection refused' } });
    const silent = setUp(() => new Promise(() => undefined));
    expect(await silent.get()).toMatchObject({
      ok: false,
      error: { message: 'no answer within 20 ms' },
    });
  });

  it('asks the database once for everyone who asks within half a minute', async () => {
    const { get, clock, reads } = setUp(() => Promise.resolve(seen(1)));
    await Promise.all(Array.from({ length: 50 }, () => get()));
    clock.time += 29_000;
    await get();
    expect(reads()).toBe(1);
    clock.time += 1000;
    await get();
    expect(reads()).toBe(2);
  });

  it('asks again when the clock was put back', async () => {
    const { get, clock, reads } = setUp(() => Promise.resolve(seen(1)));
    clock.time += 30 * 24 * 60 * 60_000;
    await get();
    clock.time = start;
    expect(await get()).toEqual({ ok: true });
    expect(reads()).toBe(2);
  });
});
