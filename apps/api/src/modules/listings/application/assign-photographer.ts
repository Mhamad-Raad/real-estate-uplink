import type { AssignPhotographerRequest } from '@uplink/contracts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import { can } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Listing } from '../domain/listing.ts';
import { ListingRuleError } from '../domain/listing-errors.ts';
import { withPhotographer, type HousePhotographer } from '../domain/listing-photographer.ts';
import {
  ensureMay,
  loadForWrite,
  saveChange,
  type ListingWriteDependencies,
} from './listing-writes.ts';
import type { HousePhotographers, ListingRepository } from './ports.ts';

export type AssignPhotographerInput = AssignPhotographerRequest & { readonly id: string };

type AssignDependencies = Pick<
  ListingWriteDependencies,
  'listings' | 'priceHistory' | 'audit' | 'transactions' | 'clock'
> & { readonly photographers: HousePhotographers };

const lockPhotographer = async (photographers: HousePhotographers, id: string) => {
  const found = await photographers.lockForHouse(id);
  if (found === null) throw new ListingRuleError('photographer_unavailable');
  return found;
};

/**
 * Gives a house to an active photographer, or takes it from the one it has. They see the house
 * from this moment, or no longer. The one it already has stays as they are, also when switched
 * off since.
 */
export const createAssignPhotographer =
  (deps: AssignDependencies) =>
  async (context: StaffContext, request: AssignPhotographerInput): Promise<Listing> =>
    deps.transactions.run(async () => {
      const current = await loadForWrite(
        deps.listings,
        context,
        'listing.assignPhotographer',
        request,
      );
      const { photographerId } = request;
      if (photographerId === current.photographerId) return current;
      const photographer =
        photographerId === null ? null : await lockPhotographer(deps.photographers, photographerId);
      const change = {
        current,
        next: withPhotographer(current, photographer),
        now: deps.clock.now(),
      };
      return saveChange(deps, context, change, 'listing.assignPhotographer');
    });

type ChoiceDependencies = {
  readonly listings: ListingRepository;
  readonly photographers: HousePhotographers;
};

/**
 * Who the house can go to, and who has it, so a page can name them. Those who may not assign get
 * only the one it has.
 */
export const createListHousePhotographers =
  ({ listings, photographers }: ChoiceDependencies) =>
  async (context: StaffContext, id: string): Promise<readonly HousePhotographer[]> => {
    const listing = await listings.findById(id);
    if (listing === null) throw new NotFoundError('listing');
    ensureMay(context, 'dashboard.view', listing);
    const { photographerId } = listing;
    const mayAssign = can(context.actor, 'listing.assignPhotographer', {
      assigneeId: photographerId,
    });
    const available = mayAssign ? await photographers.listAvailable() : [];
    if (photographerId === null || available.some((one) => one.id === photographerId)) {
      return available;
    }
    const own = await photographers.find(photographerId);
    return own === null ? available : [own, ...available];
  };
