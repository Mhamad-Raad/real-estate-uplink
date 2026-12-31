import type { Listing } from './listing.ts';
import { ListingRuleError } from './listing-errors.ts';

/** A team member a house was, or may be, given to. The role is the one they have now. */
export type HousePhotographer = {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly isActive: boolean;
};

/** Only a photographer who can sign in takes houses. */
export const canTakeHouses = ({ role, isActive }: HousePhotographer) =>
  role === 'photographer' && isActive;

/** The house given to `photographer`, or to nobody. */
export const withPhotographer = (
  listing: Listing,
  photographer: HousePhotographer | null,
): Listing => {
  if (photographer !== null && !canTakeHouses(photographer)) {
    throw new ListingRuleError('photographer_unavailable');
  }
  return { ...listing, photographerId: photographer?.id ?? null };
};
