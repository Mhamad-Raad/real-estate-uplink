import { type Area, cityIdOf } from '../area.ts';
import { APPROXIMATE_RADIUS_M, approximatePoint } from '../shared/geo.ts';
import type {
  ListingArea,
  ListingCard,
  ListingDetail,
  MapPin,
  PublicLocation,
} from './listing-public.ts';
import type { StaffListing } from './listing-staff.ts';
import { presentPrice } from './price.ts';
import { isPublicStatus } from './status.ts';

/*
 * Public presenters. Every field is copied by name, so a private field added to the staff listing
 * never reaches the public by accident.
 */

export type PresentContext = {
  readonly areas: ReadonlyMap<string, Area>;
  readonly now: Date;
  /** Rooms in the published tour, by tour id. */
  readonly tourSceneCounts?: ReadonlyMap<string, number>;
};

export const publicLocation = ({ location, locationPrecision }: StaffListing): PublicLocation => {
  switch (locationPrecision) {
    case 'exact':
      return { precision: 'exact', point: location };
    case 'approximate':
      return {
        precision: 'approximate',
        point: approximatePoint(location),
        radiusM: APPROXIMATE_RADIUS_M,
      };
  }
};

const listingArea = (areaId: string, areas: ReadonlyMap<string, Area>): ListingArea | undefined => {
  const area = areas.get(areaId);
  const cityId = cityIdOf(areaId, areas);
  const city = cityId === undefined ? undefined : areas.get(cityId);
  if (!area || !city) return undefined;
  return { id: area.id, name: area.name, cityId: city.id, cityName: city.name };
};

const sceneCount = (listing: StaffListing, context: PresentContext) =>
  listing.tourId === null ? undefined : context.tourSceneCounts?.get(listing.tourId);

/** The card, or undefined when customers may not see the listing. */
export const toListingCard = (
  listing: StaffListing,
  context: PresentContext,
): ListingCard | undefined => {
  const { status, publishedAt, facts, featured } = listing;
  const area = listingArea(listing.areaId, context.areas);
  const [coverPhoto] = listing.photos;
  if (!isPublicStatus(status) || publishedAt === null || !area || !coverPhoto) return undefined;
  return {
    id: listing.id,
    code: listing.code,
    status,
    propertyType: listing.propertyType,
    title: listing.title,
    area,
    coverPhoto,
    price: presentPrice(listing.price),
    facts: {
      ...(facts.bedrooms !== undefined && { bedrooms: facts.bedrooms }),
      ...(facts.bathrooms !== undefined && { bathrooms: facts.bathrooms }),
      sizeM2: facts.sizeM2,
    },
    hasTour: sceneCount(listing, context) !== undefined,
    isFeatured: featured !== null && Date.parse(featured.until) > context.now.getTime(),
    publishedAt,
    isSample: listing.isSample,
  };
};

export const toListingDetail = (
  listing: StaffListing,
  context: PresentContext,
): ListingDetail | undefined => {
  const card = toListingCard(listing, context);
  if (!card) return undefined;
  const scenes = sceneCount(listing, context);
  const { address } = listing;
  return {
    ...card,
    photos: listing.photos,
    description: listing.description,
    ...(listing.locationPrecision === 'exact' && address && { address }),
    facts: listing.facts,
    features: listing.features,
    ...(listing.deedType !== undefined && { deedType: listing.deedType }),
    location: publicLocation(listing),
    tour: scenes === undefined ? null : { sceneCount: scenes },
  };
};

/** The pin, or undefined when customers may not see the listing (the same rules as the card). */
export const toMapPin = (listing: StaffListing, context: PresentContext): MapPin | undefined => {
  if (!toListingCard(listing, context)) return undefined;
  const { point, precision } = publicLocation(listing);
  return {
    id: listing.id,
    code: listing.code,
    propertyType: listing.propertyType,
    point,
    precision,
    price: { amount: listing.price.ours, currency: listing.price.currency },
  };
};
