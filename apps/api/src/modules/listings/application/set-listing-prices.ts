import type { SetListingPricesRequest } from '@uplink/contracts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { withPrice, type Listing } from '../domain/listing.ts';
import { isSameValue } from './listing-audit.ts';
import { loadForWrite, saveChange, type ListingWriteDependencies } from './listing-writes.ts';

export type SetListingPricesInput = SetListingPricesRequest & { readonly id: string };

/**
 * Staff set a house's price with the version they read. Each changed field is kept in the price
 * history, and the price in US cents follows today's exchange rate. The same price again saves
 * nothing, even when the rate moved since: the recompute job (#67) follows the rate.
 */
export const createSetListingPrices =
  (deps: ListingWriteDependencies) =>
  async (context: StaffContext, request: SetListingPricesInput): Promise<Listing> =>
    deps.transactions.run(async () => {
      const current = await loadForWrite(deps.listings, context, 'listing.setPrices', request);
      if (isSameValue(request.price, current.price)) return current;
      const next = withPrice(current, request.price, await deps.exchangeRate.usdToIqd());
      const change = { current, next, now: deps.clock.now() };
      return saveChange(deps, context, change, 'listing.setPrices');
    });
