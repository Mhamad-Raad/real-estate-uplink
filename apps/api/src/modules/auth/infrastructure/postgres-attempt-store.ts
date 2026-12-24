import { rateLimits, staffSignInLocks, type Database } from '@uplink/db';
import { and, eq, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type { Clock } from '../../../shared/kernel/clock.ts';
import { windowOf, type RateLimitRule } from '../../../shared/kernel/rate-limit.ts';
import type { AttemptStore } from '../application/ports.ts';
import { pauseExpiresAt } from '../domain/pause-policy.ts';

// Subjects are emails, staff ids and addresses, so only their hash is stored.
const hashKey = (rule: RateLimitRule, subject: string) =>
  createHash('sha256').update(`${rule.name}:${subject}`).digest('base64url');

/**
 * Counts in the rate limit table (one row per subject and window, counted up in one statement,
 * so parallel attempts each get their own number) and pauses in `staff_sign_in_locks`. Writes go
 * to the database directly, never into a request's transaction.
 */
export const createPostgresAttemptStore = (db: Database, clock: Clock): AttemptStore => ({
  pauseOf: async (rule, subject) => {
    const [row] = await db
      .select({
        locks: staffSignInLocks.locks,
        firstLockedAt: staffSignInLocks.firstLockedAt,
        lockedUntil: staffSignInLocks.lockedUntil,
        untilReset: staffSignInLocks.untilReset,
      })
      .from(staffSignInLocks)
      .where(eq(staffSignInLocks.key, hashKey(rule, subject)));
    return row ?? null;
  },
  hit: async (rule, subject) => {
    const { start, end } = windowOf(clock.now(), rule.windowSeconds);
    const [row] = await db
      .insert(rateLimits)
      .values({ key: hashKey(rule, subject), windowStart: start, hits: 1, expiresAt: end })
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.windowStart],
        set: { hits: sql`${rateLimits.hits} + 1` },
      })
      .returning({ hits: rateLimits.hits });
    if (row === undefined) throw new Error('Attempt counter returned no row');
    return { hits: row.hits, windowStart: start };
  },
  // The window the attempt was counted in, which may have ended while its secret was checked.
  refund: async (rule, subject, windowStart) => {
    await db
      .update(rateLimits)
      .set({ hits: sql`greatest(${rateLimits.hits} - 1, 0)` })
      .where(
        and(eq(rateLimits.key, hashKey(rule, subject)), eq(rateLimits.windowStart, windowStart)),
      );
  },
  savePause: async (rule, subject, pause) => {
    const row = { ...pause, expiresAt: pauseExpiresAt(pause) };
    await db
      .insert(staffSignInLocks)
      .values({ key: hashKey(rule, subject), ...row })
      .onConflictDoUpdate({ target: staffSignInLocks.key, set: row });
  },
  clear: async (rule, subject) => {
    const key = hashKey(rule, subject);
    await db.delete(rateLimits).where(eq(rateLimits.key, key));
    await db.delete(staffSignInLocks).where(eq(staffSignInLocks.key, key));
  },
});
