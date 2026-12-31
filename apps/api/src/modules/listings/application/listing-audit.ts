import type { AuditChange } from '../../audit/application/audit-trail.ts';
import type { FeaturedSlot, Listing } from '../domain/listing.ts';

/**
 * A copy with keys in one order, no undefined fields and dates as ISO text, so equal values
 * print the same.
 */
const canonical = (value: unknown): unknown => {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, field]) => field !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, field]) => [key, canonical(field)]),
  );
};

/** Whether two plain values hold the same data, whatever the order of their keys. */
export const isSameValue = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

type Snapshot = NonNullable<AuditChange['after']>;

const instant = (at: Date | null) => (at === null ? null : at.toISOString());
const featuredSnapshot = (featured: FeaturedSlot | null) =>
  featured === null ? null : { until: featured.until.toISOString(), rank: featured.rank };

/**
 * The fields an audit entry keeps, as plain JSON. The audit trail masks the owner's name and
 * phone and the internal notes; the version and update stamp are in the entry itself.
 */
export const listingSnapshot = (listing: Listing): Snapshot => ({
  code: listing.code,
  status: listing.status,
  propertyType: listing.propertyType,
  price: listing.price,
  priceUsdCents: listing.priceUsdCents,
  facts: listing.facts,
  // The order of the features means nothing, so a new order alone is no change.
  features: [...listing.features].sort(),
  deedType: listing.deedType ?? null,
  areaId: listing.areaId,
  location: listing.location,
  locationPrecision: listing.locationPrecision,
  address: listing.address ?? null,
  title: listing.title,
  description: listing.description,
  owner: listing.owner,
  internalNotes: listing.internalNotes ?? null,
  featured: featuredSnapshot(listing.featured),
  photographerId: listing.photographerId,
  publishedAt: instant(listing.publishedAt),
  closedAt: instant(listing.closedAt),
});

export type ListingDiff = { readonly before: Snapshot; readonly after: Snapshot };

/** Only the fields that changed, before and after; null when nothing did. */
export const listingDiff = (before: Listing, after: Listing): ListingDiff | null => {
  const old = listingSnapshot(before);
  const changed = Object.entries(listingSnapshot(after)).filter(
    ([key, value]) => !isSameValue(old[key], value),
  );
  if (changed.length === 0) return null;
  return {
    before: Object.fromEntries(changed.map(([key]) => [key, old[key]])),
    after: Object.fromEntries(changed),
  };
};
