import { idempotencyKeys, type Database } from '@uplink/db';
import { and, eq, lt, sql } from 'drizzle-orm';
import { createHash, randomUUID } from 'node:crypto';
import type { IdempotencyStore } from '../kernel/idempotency.ts';
import type { Executor } from './drizzle-transactions.ts';

// Scopes hold an install id or an address, so only their hash is stored.
const hashScope = (scope: string) => createHash('sha256').update(scope).digest('base64url');

/**
 * A claim is one insert: it takes a free key, an expired one, or one whose request crashed. Two
 * requests with the same key can never both win, because the primary key serialises them. Saving
 * and releasing match the claim id, so a request that lost its key cannot touch the new claim.
 */
export const createPostgresIdempotencyStore = (executor: () => Executor): IdempotencyStore => ({
  claim: async ({ scope, key, requestHash }, { now, expiresAt, staleBefore }) => {
    const db = executor();
    const claimId = randomUUID();
    const fresh = {
      requestHash,
      claimId,
      responseStatus: null,
      responseBody: null,
      createdAt: now,
      expiresAt,
    };
    const scopeHash = hashScope(scope);
    const claimed = await db
      .insert(idempotencyKeys)
      .values({ scope: scopeHash, key, ...fresh })
      .onConflictDoUpdate({
        target: [idempotencyKeys.scope, idempotencyKeys.key],
        set: fresh,
        setWhere: sql`${idempotencyKeys.expiresAt} <= ${now} or (${idempotencyKeys.responseStatus} is null and ${idempotencyKeys.createdAt} <= ${staleBefore})`,
      })
      .returning({ claimId: idempotencyKeys.claimId });
    if (claimed[0]?.claimId === claimId) return { kind: 'new', claimId };
    const [existing] = await db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.scope, scopeHash), eq(idempotencyKeys.key, key)));
    if (existing === undefined) return { kind: 'in_progress' };
    if (existing.requestHash !== requestHash) return { kind: 'mismatch' };
    if (existing.responseStatus === null) return { kind: 'in_progress' };
    return {
      kind: 'replay',
      response: { status: existing.responseStatus, body: existing.responseBody },
    };
  },
  // Saved on the open transaction, so the answer commits together with the write it answers.
  save: async (claimId, { status, body }) => {
    const saved = await executor()
      .update(idempotencyKeys)
      .set({ responseStatus: status, responseBody: body })
      .where(eq(idempotencyKeys.claimId, claimId))
      .returning({ claimId: idempotencyKeys.claimId });
    return saved.length === 1;
  },
  release: async (claimId) => {
    await executor().delete(idempotencyKeys).where(eq(idempotencyKeys.claimId, claimId));
  },
});

/** Removes saved answers that have expired. Run by the worker. */
export const pruneIdempotencyKeys = async (db: Database, now: Date) => {
  await db.delete(idempotencyKeys).where(lt(idempotencyKeys.expiresAt, now));
};
