import { describe, expect, it } from 'vitest';
import { RateLimitedError } from './errors.ts';
import { createRateLimiter, windowOf, type RateLimitStore } from './rate-limit.ts';

const memoryStore = () => {
  const counts = new Map<string, number>();
  const store: RateLimitStore = {
    hit: (key, start) => {
      const id = `${key}@${start.toISOString()}`;
      counts.set(id, (counts.get(id) ?? 0) + 1);
      return Promise.resolve(counts.get(id) ?? 0);
    },
  };
  return { store, counts };
};

const rule = { name: 'submissions', limit: 2, windowSeconds: 60 };

describe('windowOf', () => {
  it('cuts time into fixed windows', () => {
    expect(windowOf(new Date('2026-12-22T10:00:59.999Z'), 60)).toEqual({
      start: new Date('2026-12-22T10:00:00Z'),
      end: new Date('2026-12-22T10:01:00Z'),
    });
  });
});

describe('rate limiter', () => {
  it('lets hits through up to the limit, then says when to retry', async () => {
    const { store } = memoryStore();
    const limit = createRateLimiter(store, { now: () => new Date('2026-12-22T10:00:45Z') });
    await limit(rule, 'install-1');
    await limit(rule, 'install-1');
    const third = limit(rule, 'install-1');
    await expect(third).rejects.toBeInstanceOf(RateLimitedError);
    await expect(third).rejects.toMatchObject({ retryAfterSeconds: 15 });
  });

  it('counts each subject and each rule on its own', async () => {
    const { store, counts } = memoryStore();
    const limit = createRateLimiter(store, { now: () => new Date('2026-12-22T10:00:00Z') });
    await limit(rule, 'install-1');
    await limit(rule, 'install-2');
    await limit({ ...rule, name: 'callbacks' }, 'install-1');
    expect([...counts.values()]).toEqual([1, 1, 1]);
  });

  it('starts again in the next window', async () => {
    const { store } = memoryStore();
    let now = new Date('2026-12-22T10:00:59Z');
    const limit = createRateLimiter(store, { now: () => now });
    await limit(rule, 'install-1');
    await limit(rule, 'install-1');
    now = new Date('2026-12-22T10:01:00Z');
    await expect(limit(rule, 'install-1')).resolves.toBeUndefined();
  });

  it('refuses a rule with no limit or window', async () => {
    const limit = createRateLimiter(memoryStore().store, { now: () => new Date() });
    await expect(limit({ ...rule, windowSeconds: 0 }, 'x')).rejects.toThrow('above zero');
    await expect(limit({ ...rule, limit: 1.5 }, 'x')).rejects.toThrow('above zero');
  });
});
