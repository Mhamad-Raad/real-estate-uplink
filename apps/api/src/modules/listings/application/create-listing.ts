import type { ListingWrite } from '@uplink/contracts';
import { ensureCan } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { createListing, ensureValidNewListing, type Listing } from '../domain/listing.ts';
import { listingCodeOf } from '../domain/listing-code.ts';
import { ensurePlace } from '../domain/listing-place.ts';
import { listingInputOf } from './listing-input.ts';
import { listingSnapshot } from './listing-audit.ts';
import { listingRowOf } from './listing-row.ts';
import { historyOf, type ListingWriteDependencies } from './listing-writes.ts';

/**
 * Staff add a house as a draft. Setting its price needs `listing.setPrices`; a draft cannot have
 * a Featured place. The area is locked before the house is written, and the house, its first
 * price history and the audit entry commit together.
 */
export const createCreateListing =
  (deps: ListingWriteDependencies) =>
  async (context: StaffContext, write: ListingWrite): Promise<Listing> => {
    ensureCan(context.actor, 'listing.create');
    ensureCan(context.actor, 'listing.setPrices');
    const input = listingInputOf(write);
    const now = deps.clock.now();
    ensureValidNewListing(input);
    return deps.transactions.run(async () => {
      ensurePlace(await deps.areas.lockForListing(input.details.areaId), null);
      const usdToIqd = await deps.exchangeRate.usdToIqd();
      const { id, codeNumber } = await deps.listings.nextIdentity();
      const code = listingCodeOf(codeNumber);
      const stamp = { actorId: context.actor.id, now };
      const listing = createListing({ ...input, id, code, usdToIqd }, stamp);
      await deps.listings.insert(listingRowOf(listing));
      await deps.priceHistory.append(historyOf(id, null, listing.price, stamp));
      await deps.audit.recordStaffWrite(context, {
        action: 'listing.create',
        entity: 'listing',
        entityId: id,
        before: null,
        after: listingSnapshot(listing),
      });
      return listing;
    });
  };
