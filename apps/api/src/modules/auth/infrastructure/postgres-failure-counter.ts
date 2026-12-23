import { rateLimits, type Database } from '@uplink/db';
import { and, eq, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type { Clock } from '../../../shared/kernel/clock.ts';
import { windowOf, type RateLimitRule } from '../../../shared/kernel/rate-limit.ts';
import type { FailureCounter } from '../application/ports.ts';

// Subjects are emails and addresses, so only their hash is stored (as the rate limit store does).
const hashKey = (rule: RateLimitRule, subject: string) =>
  createHash('sha256').update(`${rule.name}:${subject}`).digest('base64url');

/**
 * Failure counts in the rate limit table, one row per subject and window. Writes go to the
 * database directly: a failed sign-in must count even when its request is undone.
 */
export const createPostgresFailureCounter = (db: Database, clock: Clock): FailureCounter => ({
  count: async (rule, subject) => {
    const { start } = windowOf(clock.now(), rule.windowSeconds);
    const [row] = await db
      .select({ hits: rateLimits.hits })
      .from(rateLimits)
      .where(and(eq(rateLimits.key, hashKey(rule, subject)), eq(rateLimits.windowStart, start)));
    return row?.hits ?? 0;
  },
  record: async (rule, subject) => {
    const { start, end } = windowOf(clock.now(), rule.windowSeconds);
    const [row] = await db
      .insert(rateLimits)
      .values({ key: hashKey(rule, subject), windowStart: start, hits: 1, expiresAt: end })
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.windowStart],
        set: { hits: sql`${rateLimits.hits} + 1` },
      })
      .returning({ hits: rateLimits.hits });
    return row?.hits ?? 1;
  },
});
