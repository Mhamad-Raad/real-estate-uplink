import { rateLimits, type Database } from '@uplink/db';
import { and, eq, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type { Clock } from '../../../shared/kernel/clock.ts';
import type { OneUseMarks } from '../application/ports.ts';

// Marks live in the rate limit table, outside any window, so the worker prunes them the same way.
const NO_WINDOW = new Date(0);

const hashKey = (key: string) => createHash('sha256').update(`mark:${key}`).digest('base64url');

/**
 * One statement per take: a live mark gets one more hit (refused), an expired or missing one
 * starts again at one (taken). Two parallel takes of the same mark can never both win.
 */
export const createPostgresOneUseMarks = (db: Database, clock: Clock): OneUseMarks => ({
  take: async (key, seconds) => {
    const now = clock.now();
    const expiresAt = new Date(now.getTime() + seconds * 1000);
    const live = sql`${rateLimits.expiresAt} > ${now.toISOString()}::timestamptz`;
    const [row] = await db
      .insert(rateLimits)
      .values({ key: hashKey(key), windowStart: NO_WINDOW, hits: 1, expiresAt })
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.windowStart],
        set: {
          hits: sql`case when ${live} then ${rateLimits.hits} + 1 else 1 end`,
          expiresAt: sql`case when ${live} then ${rateLimits.expiresAt} else excluded.expires_at end`,
        },
      })
      .returning({ hits: rateLimits.hits });
    return row?.hits === 1;
  },
  release: async (key) => {
    await db
      .delete(rateLimits)
      .where(and(eq(rateLimits.key, hashKey(key)), eq(rateLimits.windowStart, NO_WINDOW)));
  },
});
