import { describe, expect, it } from 'vitest';
import { fixedClock, inMemoryAttempts } from '../../../../tests/support/in-memory-auth.ts';
import { RateLimitedError } from '../../../shared/kernel/errors.ts';
import type { SecretLimit } from '../domain/sign-in-limits.ts';
import { takeAttempt } from './attempts.ts';

const limit: SecretLimit = { name: 'test.limit', limit: 3, windowSeconds: 60, pause: 'fixed' };
const use = { limit, subject: 'member' } as const;

describe('takeAttempt', () => {
  it('gives a right secret its try back in the window it was counted in', async () => {
    // Two seconds before a window ends.
    const clock = fixedClock(new Date('2026-12-23T10:00:58Z'));
    const store = inMemoryAttempts(clock);
    await (await takeAttempt(store, clock, [use])).failed();
    await (await takeAttempt(store, clock, [use])).failed();
    const slow = await takeAttempt(store, clock, [use]);
    // The secret takes a while to check; the next window has started by the time it is right.
    clock.advance(5);
    const inNewWindow = await takeAttempt(store, clock, [use]);
    await slow.succeeded();
    expect((await store.hit(limit, 'member')).hits).toBe(2);
    await inNewWindow.succeeded();
    clock.advance(-5);
    expect((await store.hit(limit, 'member')).hits).toBe(3);
  });

  it('refuses before the check once the limit is used, and pauses for one window', async () => {
    const clock = fixedClock();
    const store = inMemoryAttempts(clock);
    for (let tried = 0; tried < 2; tried += 1)
      await (await takeAttempt(store, clock, [use])).failed();
    const failed = await (await takeAttempt(store, clock, [use])).failed();
    expect(failed.refusal).toBeInstanceOf(RateLimitedError);
    expect(failed.paused.map((paused) => paused.pause.untilReset)).toEqual([false]);
    await expect(takeAttempt(store, clock, [use])).rejects.toThrow(RateLimitedError);
  });

  it('gives the other limits their try back when one is over', async () => {
    const clock = fixedClock();
    const store = inMemoryAttempts(clock);
    const other = { limit: { ...limit, name: 'test.other', limit: 10 }, subject: 'address' };
    for (let tried = 0; tried < 3; tried += 1) {
      await (
        await takeAttempt(store, clock, [{ ...use, limit: { ...limit, pause: 'none' } }])
      ).failed();
    }
    await expect(
      takeAttempt(store, clock, [{ ...use, limit: { ...limit, pause: 'none' } }, other]),
    ).rejects.toThrow(RateLimitedError);
    expect((await store.hit(other.limit, 'address')).hits).toBe(1);
  });
});
