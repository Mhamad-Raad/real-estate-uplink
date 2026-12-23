import { listings, submissions } from '@uplink/db';
import { eq } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { AreaUsage } from '../application/ports.ts';

/** Any house (deleted ones too, which can come back) or owner submission in the area. */
export const createDrizzleAreaUsage = (executor: () => Executor): AreaUsage => ({
  isInUse: async (areaId) => {
    const [listing] = await executor()
      .select({ id: listings.id })
      .from(listings)
      .where(eq(listings.areaId, areaId))
      .limit(1);
    if (listing !== undefined) return true;
    const [submission] = await executor()
      .select({ id: submissions.id })
      .from(submissions)
      .where(eq(submissions.areaId, areaId))
      .limit(1);
    return submission !== undefined;
  },
});
