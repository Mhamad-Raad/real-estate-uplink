import type { SaveListingRequest } from '@uplink/contracts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { withDetails, withFeatured, withPrice, type Listing } from '../domain/listing.ts';
import { ensurePlace } from '../domain/listing-place.ts';
import { featuredSnapshot, isSameValue } from './listing-audit.ts';
import { listingInputOf, type ListingInput } from './listing-input.ts';
import {
  ensureMay,
  loadForWrite,
  saveChange,
  type ListingWriteDependencies,
} from './listing-writes.ts';

export type UpdateListingInput = SaveListingRequest & { readonly id: string };

/** The price and the Featured place change only when the request changes them. */
const applyInput = async (
  deps: ListingWriteDependencies,
  context: StaffContext,
  { current, input, now }: { current: Listing; input: ListingInput; now: Date },
): Promise<Listing> => {
  let next = withDetails(current, input.details);
  if (!isSameValue(input.price, current.price)) {
    ensureMay(context, 'listing.setPrices', current);
    next = withPrice(next, input.price, await deps.exchangeRate.usdToIqd());
  }
  if (!isSameValue(featuredSnapshot(input.featured), featuredSnapshot(current.featured))) {
    ensureMay(context, 'listing.feature', current);
    next = withFeatured(next, input.featured, now);
  }
  return next;
};

/**
 * Staff save the whole house with the version they read. A changed price also needs
 * `listing.setPrices` and is kept in the price history; a changed Featured place needs
 * `listing.feature`. The area is locked while the house is saved into it.
 */
export const createUpdateListing =
  (deps: ListingWriteDependencies) =>
  async (context: StaffContext, request: UpdateListingInput): Promise<Listing> =>
    deps.transactions.run(async () => {
      const current = await loadForWrite(deps.listings, context, 'listing.edit', request);
      const input = listingInputOf(request.listing);
      ensurePlace(await deps.areas.lockForListing(input.details.areaId), current);
      const now = deps.clock.now();
      const next = await applyInput(deps, context, { current, input, now });
      return saveChange(deps, context, { current, next, now }, 'listing.update');
    });
