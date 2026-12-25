import type { ListingWrite, StaffListing } from '@uplink/contracts';

/** What staff write about a house, taken from the house as it is now. A save replaces all of it. */
export const writeOf = (listing: StaffListing): ListingWrite => ({
  propertyType: listing.propertyType,
  price: listing.price,
  facts: listing.facts,
  features: listing.features,
  ...(listing.deedType !== undefined && { deedType: listing.deedType }),
  areaId: listing.areaId,
  location: listing.location,
  locationPrecision: listing.locationPrecision,
  ...(listing.address !== undefined && { address: listing.address }),
  title: listing.title,
  description: listing.description,
  owner: listing.owner,
  ...(listing.internalNotes !== undefined && { internalNotes: listing.internalNotes }),
  featured: listing.featured,
});
