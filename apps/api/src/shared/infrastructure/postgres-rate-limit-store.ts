import { rateLimits, type Database } from '@uplink/db';
import { lt, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type { RateLimitStore } from '../kernel/rate-limit.ts';

// Keys can hold an address or an install id, so only their hash is stored.
const hashKey = (key: string) => createHash('sha256').update(key).digest('base64url');

/**
 * One row per key and window, counted up in a single statement, so parallel hits never race.
 * Counts go to the database directly, never into the request's transaction: a request that is
 * undone still counts. So `rateLimit()` must run before `idempotent()`, outside its transaction.
 */
export const createPostgresRateLimitStore = (db: Database): RateLimitStore => ({
  hit: async (key, windowStart, windowEnd) => {
    const [row] = await db
      .insert(rateLimits)
      .values({ key: hashKey(key), windowStart, hits: 1, expiresAt: windowEnd })
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.windowStart],
        set: { hits: sql`${rateLimits.hits} + 1` },
      })
      .returning({ hits: rateLimits.hits });
    if (row === undefined) throw new Error('Rate limit counter returned no row');
    return row.hits;
  },
});

/** Removes windows that have ended. Run by the worker. */
export const pruneRateLimits = async (db: Database, now: Date) => {
  await db.delete(rateLimits).where(lt(rateLimits.expiresAt, now));
};
