import { rateLimits } from '@uplink/db';
import { lt } from 'drizzle-orm';
import { afterAll, describe, expect, inject, it } from 'vitest';
import {
  createPostgresRateLimitStore,
  pruneRateLimits,
} from '../../src/shared/infrastructure/postgres-rate-limit-store.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { memoryLogger } from '../support/logger.ts';

const { db, close } = connectDatabase(
  { DATABASE_URL: inject('databaseUrl'), DATABASE_POOL_MAX: 5 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const start = new Date('2026-12-22T10:00:00Z');
const end = new Date('2026-12-22T10:01:00Z');

describe('Postgres rate limit store', () => {
  it('counts parallel hits without losing any', async () => {
    const store = createPostgresRateLimitStore(db);
    const counts = await Promise.all(
      Array.from({ length: 20 }, () => store.hit('callbacks:203.0.113.7', start, end)),
    );
    expect([...counts].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('keeps windows apart and stores only a hash of the key', async () => {
    const store = createPostgresRateLimitStore(db);
    expect(await store.hit('login:198.51.100.4', start, end)).toBe(1);
    expect(await store.hit('login:198.51.100.4', end, new Date('2026-12-22T10:02:00Z'))).toBe(1);
    const keys = (await db.select({ key: rateLimits.key }).from(rateLimits)).map((row) => row.key);
    expect(keys.join()).not.toContain('198.51.100.4');
  });

  it('prunes windows that have ended', async () => {
    const store = createPostgresRateLimitStore(db);
    await store.hit('prune:old', start, end);
    // Other files write windows with real dates to the same database, so check only what is older
    // than the cutoff.
    const cutoff = new Date('2026-12-22T11:00:00Z');
    await pruneRateLimits(db, cutoff);
    const left = await db
      .select({ key: rateLimits.key })
      .from(rateLimits)
      .where(lt(rateLimits.expiresAt, cutoff));
    expect(left).toEqual([]);
  });
});
