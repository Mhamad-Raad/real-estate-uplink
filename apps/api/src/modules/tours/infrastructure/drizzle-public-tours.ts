import { listings, tours } from '@uplink/db';
import { and, eq, isNotNull, type SQL } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { PublicTours } from '../application/ports.ts';

/**
 * Published tours in Postgres: one column of one row. `isPublicHouse` is the listings module's own
 * rule for which houses customers may see, so a tour never outlives its house.
 */
export const createDrizzlePublicTours = (
  executor: () => Executor,
  isPublicHouse: (db: Executor) => SQL | undefined,
): PublicTours => ({
  findByCode: async (code) => {
    const db = executor();
    const [row] = await db
      .select({ published: tours.published })
      .from(tours)
      .innerJoin(listings, eq(listings.id, tours.listingId))
      .where(and(eq(listings.code, code), isNotNull(tours.published), isPublicHouse(db)));
    return row?.published ?? null;
  },
});
