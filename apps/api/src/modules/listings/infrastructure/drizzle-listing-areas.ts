import { areas } from '@uplink/db';
import { eq } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { ListingAreas } from '../application/ports.ts';

/**
 * Reads a house's area under a share lock held until the unit of work ends, so the area cannot
 * be archived or moved while the house is saved into it. Locks that one row only.
 */
export const createDrizzleListingAreas = (executor: () => Executor): ListingAreas => ({
  lockForListing: async (areaId) => {
    const [row] = await executor()
      .select({ id: areas.id, kind: areas.kind, archivedAt: areas.archivedAt })
      .from(areas)
      .where(eq(areas.id, areaId))
      .for('share');
    return row ?? null;
  },
});
