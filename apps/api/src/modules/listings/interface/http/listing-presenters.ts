import type { I18nText, Photo, PriceChange, StaffListing } from '@uplink/contracts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import { assertNever } from '../../../../shared/kernel/assert-never.ts';
import type { ListingView } from '../../application/read-listings.ts';
import type { ListingPhoto, PriceHistoryRecord } from '../../application/read-ports.ts';
import type { Listing } from '../../domain/listing.ts';
import type { ListingPrice } from '../../domain/listing-price.ts';

/*
 * Staff presenters. Every field is copied by name, so nothing reaches an answer by accident, and
 * the owner and the internal notes only reach those the use case says may see them.
 */

const copyText = ({ ckb, ar, en }: I18nText): I18nText => ({
  ckb,
  ...(ar !== undefined && { ar }),
  ...(en !== undefined && { en }),
});

const copyPrice = ({ currency, official, ours, terms }: ListingPrice): StaffListing['price'] => {
  const base = { currency, official, ours };
  switch (terms.kind) {
    case 'cash':
      return { ...base, terms: { kind: 'cash' } };
    case 'installments': {
      const { downPayment, monthlyPayment, months } = terms;
      return { ...base, terms: { kind: 'installments', downPayment, monthlyPayment, months } };
    }
    case 'rent':
      return {
        ...base,
        terms: {
          kind: 'rent',
          period: terms.period,
          ...(terms.deposit !== undefined && { deposit: terms.deposit }),
        },
      };
    default:
      return assertNever(terms);
  }
};

const copyFacts = (facts: Listing['facts']): StaffListing['facts'] => ({
  ...(facts.bedrooms !== undefined && { bedrooms: facts.bedrooms }),
  ...(facts.bathrooms !== undefined && { bathrooms: facts.bathrooms }),
  sizeM2: facts.sizeM2,
  ...(facts.landM2 !== undefined && { landM2: facts.landM2 }),
  ...(facts.floors !== undefined && { floors: facts.floors }),
  ...(facts.floorNumber !== undefined && { floorNumber: facts.floorNumber }),
  ...(facts.yearBuilt !== undefined && { yearBuilt: facts.yearBuilt }),
  furnished: facts.furnished,
});

/** A photo with a URL for every size, or null when one of them cannot be served. */
const presentPhoto = (photo: ListingPhoto, mediaUrl: MediaUrl): Photo | null => {
  const variants: Photo['variants'][number][] = [];
  for (const { width, key } of photo.variants) {
    const url = mediaUrl(key);
    if (url === null) return null;
    variants.push({ width, url });
  }
  const { id, width, height, placeholder } = photo;
  return { id, width, height, placeholder, variants };
};

/** The photos that can be served; one that cannot is left out whole, never shown broken. */
const presentPhotos = (photos: readonly ListingPhoto[], mediaUrl: MediaUrl): Photo[] =>
  photos.flatMap((photo) => {
    const shown = presentPhoto(photo, mediaUrl);
    return shown === null ? [] : [shown];
  });

const instant = (at: Date | null) => (at === null ? null : at.toISOString());

/** Only for those who handle the deal: the owner's name and phone, and the internal notes. */
const privateFields = ({ owner, internalNotes }: Listing) => ({
  owner: { name: owner.name, phone: owner.phone },
  ...(internalNotes !== undefined && { internalNotes }),
});

export const presentStaffListing = (
  { listing, photos, showsPrivate }: ListingView,
  mediaUrl: MediaUrl,
): StaffListing => ({
  id: listing.id,
  code: listing.code,
  status: listing.status,
  propertyType: listing.propertyType,
  price: copyPrice(listing.price),
  priceUsdCents: listing.priceUsdCents,
  facts: copyFacts(listing.facts),
  features: [...listing.features],
  ...(listing.deedType !== undefined && { deedType: listing.deedType }),
  areaId: listing.areaId,
  location: { lat: listing.location.lat, lng: listing.location.lng },
  locationPrecision: listing.locationPrecision,
  ...(listing.address !== undefined && { address: copyText(listing.address) }),
  title: copyText(listing.title),
  description: copyText(listing.description),
  ...(showsPrivate && privateFields(listing)),
  featured:
    listing.featured === null
      ? null
      : { until: listing.featured.until.toISOString(), rank: listing.featured.rank },
  photos: presentPhotos(photos, mediaUrl),
  tourId: listing.tourId,
  ownerAgreementMediaId: listing.ownerAgreementMediaId,
  publishedAt: instant(listing.publishedAt),
  closedAt: instant(listing.closedAt),
  createdBy: listing.createdBy,
  updatedBy: listing.updatedBy,
  version: listing.version,
  createdAt: listing.createdAt.toISOString(),
  updatedAt: listing.updatedAt.toISOString(),
  isSample: listing.isSample,
});

export const presentPriceChange = (change: PriceHistoryRecord): PriceChange => ({
  id: change.id,
  field: change.field,
  oldValue: change.oldValue,
  newValue: change.newValue,
  currency: change.currency,
  deal: change.deal,
  rentPeriod: change.rentPeriod,
  changedBy: change.changedBy,
  changedAt: change.changedAt.toISOString(),
});
