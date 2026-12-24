import { approximatePoint, paymentOf } from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';
import type { Listing } from '../domain/listing.ts';
import { dealOf } from '../domain/listing-price.ts';
import type { ListingRow } from './ports.ts';

/** The words a house is found by: its title in every language and its code. */
const searchWords = ({ title, code }: Listing) =>
  [title.ckb, title.ar, title.en, code].filter((text) => text !== undefined).join(' ');

/**
 * The house with the columns worked out from it, for the repository. The public point is the
 * exact one, or the snapped one when the place is hidden, so a map search never sees the real
 * point of a hidden house. The search text holds no address, which could give a hidden house away;
 * area and city names are found through the areas' own search text.
 */
export const listingRowOf = (listing: Listing): ListingRow => ({
  listing,
  derived: {
    deal: dealOf(listing.price.terms),
    payment: paymentOf(listing.price.terms) ?? null,
    publicLocation:
      listing.locationPrecision === 'exact' ? listing.location : approximatePoint(listing.location),
    searchText: normalizeSearchText(searchWords(listing)),
  },
});
