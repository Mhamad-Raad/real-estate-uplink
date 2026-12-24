import type { ListingFeatured, ListingWrite } from '@uplink/contracts';
import type { FeaturedSlot, ListingDetails } from '../domain/listing.ts';
import type { ListingPrice } from '../domain/listing-price.ts';

/** A staff write split into what each rule and permission looks at. */
export type ListingInput = {
  readonly details: ListingDetails;
  readonly price: ListingPrice;
  readonly featured: FeaturedSlot | null;
};

export const featuredSlotOf = (featured: ListingFeatured): FeaturedSlot => ({
  until: new Date(featured.until),
  rank: featured.rank,
});

/** The parsed request body as domain values; times become dates. */
export const listingInputOf = ({ price, featured, ...details }: ListingWrite): ListingInput => ({
  details,
  price,
  featured: featured === null ? null : featuredSlotOf(featured),
});
