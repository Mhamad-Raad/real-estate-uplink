import { auditLog, staff } from '@uplink/db';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type {
  ListingHistoryReader,
  ListingHistoryRecord,
  ListingHistorySlice,
} from '../application/read-ports.ts';
import { atMicros, microsOf } from './micros.ts';

/** One row more than asked for, to know whether another page follows. */
export const listingHistoryQuery = (
  executor: Executor,
  listingId: string,
  { after, limit }: ListingHistorySlice,
) =>
  executor
    .select({
      id: auditLog.id,
      actorId: auditLog.actorId,
      actorName: staff.name,
      before: auditLog.before,
      after: auditLog.after,
      at: auditLog.at,
      key: microsOf(auditLog.at),
    })
    .from(auditLog)
    .leftJoin(staff, eq(staff.id, auditLog.actorId))
    .where(
      and(
        eq(auditLog.entity, 'listing'),
        eq(auditLog.entityId, listingId),
        after === null
          ? undefined
          : sql`(${auditLog.at}, ${auditLog.id}) < (${atMicros(after.key)}, ${after.id}::bigint)`,
      ),
    )
    .orderBy(desc(auditLog.at), desc(auditLog.id))
    .limit(limit + 1);

/** A snapshot column: an object, or null. */
const snapshotOf = (value: unknown): ListingHistoryRecord['after'] =>
  typeof value === 'object' && value !== null ? { ...value } : null;

/** Reads the audit log of houses; rows are written by the audit module. */
export const createDrizzleListingHistory = (executor: () => Executor): ListingHistoryReader => ({
  list: async (listingId, slice) => {
    const rows = await listingHistoryQuery(executor(), listingId, slice);
    const page = rows.slice(0, slice.limit);
    const last = page.at(-1);
    return {
      items: page.map(({ id, actorId, actorName, before, after, at }) => ({
        id,
        actor: actorId === null || actorName === null ? null : { id: actorId, name: actorName },
        before: snapshotOf(before),
        after: snapshotOf(after),
        at,
      })),
      next:
        rows.length > slice.limit && last !== undefined
          ? { key: Number(last.key), id: last.id }
          : null,
    };
  },
});
