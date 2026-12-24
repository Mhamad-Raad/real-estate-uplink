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

/**
 * The parsed request body as domain values; times become dates. Each detail is named, so a field
 * added to the request reaches the house only once it is added here.
 */
export const listingInputOf = (write: ListingWrite): ListingInput => ({
  details: {
    propertyType: write.propertyType,
    facts: write.facts,
    features: write.features,
    deedType: write.deedType,
    areaId: write.areaId,
    location: write.location,
    locationPrecision: write.locationPrecision,
    address: write.address,
    title: write.title,
    description: write.description,
    owner: write.owner,
    internalNotes: write.internalNotes,
  },
  price: write.price,
  featured: write.featured === null ? null : featuredSlotOf(write.featured),
});
