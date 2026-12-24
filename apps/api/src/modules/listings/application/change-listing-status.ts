import type { ChangeListingStatusRequest } from '@uplink/contracts';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { StaffAction } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { withStatus, type Listing } from '../domain/listing.ts';
import type { ListingStatus } from '../domain/vocabulary.ts';
import { loadForWrite, saveChange, type ListingWriteDependencies } from './listing-writes.ts';

export type ChangeListingStatusInput = ChangeListingStatusRequest & { readonly id: string };

/**
 * Who may move a house to each status (PLAN §7). Putting it on the market, also back from
 * reserved, and the review's refusal are a manager's call, like archiving; editors move it
 * through the rest of the deal.
 */
export const statusAction = (to: ListingStatus): StaffAction => {
  switch (to) {
    case 'published':
    case 'rejected':
      return 'listing.publish';
    case 'archived':
      return 'listing.archive';
    case 'draft':
    case 'in_review':
    case 'reserved':
    case 'sold':
    case 'rented':
      return 'listing.edit';
    default:
      return assertNever(to);
  }
};

/**
 * Staff move a house along the status machine, with the version they read. The house's area is
 * read under the share lock, so it cannot be archived while the house is published in it.
 */
export const createChangeListingStatus =
  (deps: ListingWriteDependencies) =>
  async (context: StaffContext, request: ChangeListingStatusInput): Promise<Listing> =>
    deps.transactions.run(async () => {
      const action = statusAction(request.status);
      const current = await loadForWrite(deps.listings, context, action, request);
      const area = await deps.areas.lockForListing(current.areaId);
      const now = deps.clock.now();
      const next = withStatus(current, request.status, { now, area });
      return saveChange(deps, context, { current, next, now }, 'listing.changeStatus');
    });
