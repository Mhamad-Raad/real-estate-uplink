import {
  APPROXIMATE_RADIUS_M,
  type ListingCard,
  type ListingDetail,
  type MapPin,
  PHOTO_LIMITS,
  presentPrice,
  type PublicLocation,
} from '@uplink/contracts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import { assertNever } from '../../../../shared/kernel/assert-never.ts';
import type {
  PublicHouse,
  PublicHousePin,
  PublicHouseSummary,
} from '../../application/public-read-ports.ts';
import type {
  PublicHouseCard,
  PublicHousePageView,
} from '../../application/read-public-listings.ts';
import { copyFacts, copyText, presentPhoto } from './presenter-parts.ts';

/*
 * Public presenters. They take only the public read shapes, which have no private field, and copy
 * every field by name.
 */

const presentArea = ({ area, city }: Pick<PublicHouseSummary, 'area' | 'city'>) => ({
  id: area.id,
  name: copyText(area.name),
  cityId: city.id,
  cityName: copyText(city.name),
});

type Shared = Omit<PublicHouseCard, 'facts' | 'cover'>;

/** What the card and the house page both show. */
const presentShared = (house: Shared) => ({
  id: house.id,
  code: house.code,
  status: house.status,
  propertyType: house.propertyType,
  title: copyText(house.title),
  area: presentArea(house),
  price: presentPrice(house.price),
  hasTour: house.tourSceneCount > 0,
  isFeatured: house.isFeatured,
  publishedAt: house.publishedAt.toISOString(),
  isSample: house.isSample,
});

const presentCard = (house: PublicHouseCard, mediaUrl: MediaUrl): ListingCard => {
  const { bedrooms, bathrooms, sizeM2 } = house.facts;
  return {
    ...presentShared(house),
    coverPhoto: presentPhoto(mediaUrl)(house.cover),
    facts: {
      ...(bedrooms !== undefined && { bedrooms }),
      ...(bathrooms !== undefined && { bathrooms }),
      sizeM2,
    },
  };
};

export const presentCards = (
  houses: readonly PublicHouseCard[],
  mediaUrl: MediaUrl,
): ListingCard[] => houses.map((house) => presentCard(house, mediaUrl));

const presentPlace = ({ precision, publicPoint }: PublicHouse['place']): PublicLocation => {
  const point = { lat: publicPoint.lat, lng: publicPoint.lng };
  switch (precision) {
    case 'exact':
      return { precision, point };
    case 'approximate':
      return { precision, point, radiusM: APPROXIMATE_RADIUS_M };
    default:
      return assertNever(precision);
  }
};

export const presentDetail = (house: PublicHousePageView, mediaUrl: MediaUrl): ListingDetail => {
  const [cover, ...others] = house.photos;
  const coverPhoto = presentPhoto(mediaUrl)(cover);
  const morePhotos = others.slice(0, PHOTO_LIMITS.perListing - 1).map(presentPhoto(mediaUrl));
  return {
    ...presentShared(house),
    coverPhoto,
    photos: [coverPhoto, ...morePhotos],
    description: copyText(house.description),
    ...(house.address !== null && { address: copyText(house.address) }),
    facts: copyFacts(house.facts),
    features: [...house.features],
    ...(house.deedType !== null && { deedType: house.deedType }),
    location: presentPlace(house.place),
    tour: house.tourSceneCount > 0 ? { sceneCount: house.tourSceneCount } : null,
  };
};

export const presentPin = (pin: PublicHousePin): MapPin => ({
  id: pin.id,
  code: pin.code,
  propertyType: pin.propertyType,
  point: { lat: pin.publicPoint.lat, lng: pin.publicPoint.lng },
  precision: pin.precision,
  price: { amount: pin.price.amount, currency: pin.price.currency },
});
