import { idempotencyKeys, type Database } from '@uplink/db';
import { and, eq, lt, sql } from 'drizzle-orm';
import type { IdempotencyStore } from '../kernel/idempotency.ts';

const byKey = (scope: string, key: string) =>
  and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key));

/**
 * A claim is one insert: it takes a free key, an expired one, or one whose request crashed. Two
 * requests with the same key can never both win, because the primary key serialises them.
 */
export const createPostgresIdempotencyStore = (db: Database): IdempotencyStore => ({
  claim: async ({ scope, key, requestHash }, { now, expiresAt, staleBefore }) => {
    const fresh = {
      requestHash,
      responseStatus: null,
      responseBody: null,
      createdAt: now,
      expiresAt,
    };
    const claimed = await db
      .insert(idempotencyKeys)
      .values({ scope, key, ...fresh })
      .onConflictDoUpdate({
        target: [idempotencyKeys.scope, idempotencyKeys.key],
        set: fresh,
        setWhere: sql`${idempotencyKeys.expiresAt} <= ${now} or (${idempotencyKeys.responseStatus} is null and ${idempotencyKeys.createdAt} <= ${staleBefore})`,
      })
      .returning({ scope: idempotencyKeys.scope });
    if (claimed.length > 0) return { kind: 'new' };
    const [existing] = await db.select().from(idempotencyKeys).where(byKey(scope, key));
    if (existing === undefined) return { kind: 'in_progress' };
    if (existing.requestHash !== requestHash) return { kind: 'mismatch' };
    if (existing.responseStatus === null) return { kind: 'in_progress' };
    return {
      kind: 'replay',
      response: { status: existing.responseStatus, body: existing.responseBody },
    };
  },
  save: async (scope, key, { status, body }) => {
    await db
      .update(idempotencyKeys)
      .set({ responseStatus: status, responseBody: body })
      .where(byKey(scope, key));
  },
  release: async (scope, key) => {
    await db.delete(idempotencyKeys).where(byKey(scope, key));
  },
});

/** Removes saved answers that have expired. Run by the worker. */
export const pruneIdempotencyKeys = async (db: Database, now: Date) => {
  await db.delete(idempotencyKeys).where(lt(idempotencyKeys.expiresAt, now));
};
