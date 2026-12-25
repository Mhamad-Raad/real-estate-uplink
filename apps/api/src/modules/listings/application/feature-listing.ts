import type { FeatureListingRequest, UnfeatureListingRequest } from '@uplink/contracts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { withFeatured, type Listing } from '../domain/listing.ts';
import { featuredSlotOf } from './listing-input.ts';
import { loadForWrite, saveChange, type ListingWriteDependencies } from './listing-writes.ts';

export type FeatureListingInput = FeatureListingRequest & { readonly id: string };
export type UnfeatureListingInput = UnfeatureListingRequest & { readonly id: string };

/** Managers put a house in the Featured row, or move it there, until a time in the future. */
export const createFeatureListing =
  (deps: ListingWriteDependencies) =>
  async (context: StaffContext, request: FeatureListingInput): Promise<Listing> =>
    deps.transactions.run(async () => {
      const current = await loadForWrite(deps.listings, context, 'listing.feature', request);
      const now = deps.clock.now();
      const next = withFeatured(current, featuredSlotOf(request.featured), now);
      return saveChange(deps, context, { current, next, now }, 'listing.feature');
    });

/** Managers take a house out of the Featured row. A house that is not in it stays as it is. */
export const createUnfeatureListing =
  (deps: ListingWriteDependencies) =>
  async (context: StaffContext, request: UnfeatureListingInput): Promise<Listing> =>
    deps.transactions.run(async () => {
      const current = await loadForWrite(deps.listings, context, 'listing.feature', request);
      const now = deps.clock.now();
      const next = withFeatured(current, null, now);
      return saveChange(deps, context, { current, next, now }, 'listing.unfeature');
    });
