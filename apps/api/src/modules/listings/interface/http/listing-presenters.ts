import type {
  HousePhotographer,
  ListingHistoryEntry,
  PriceChange,
  StaffListing,
} from '@uplink/contracts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import { assertNever } from '../../../../shared/kernel/assert-never.ts';
import type { ListingHistoryView } from '../../application/listing-history.ts';
import type { ListingView } from '../../application/read-listings.ts';
import type { PriceHistoryRecord } from '../../application/read-ports.ts';
import type { Listing } from '../../domain/listing.ts';
import {
  canTakeHouses,
  type HousePhotographer as Photographer,
} from '../../domain/listing-photographer.ts';
import type { ListingPrice } from '../../domain/listing-price.ts';
import { copyFacts, copyText, presentPhoto } from './presenter-parts.ts';

/*
 * Staff presenters. Every field is copied by name, so nothing reaches an answer by accident, and
 * the owner and the internal notes only reach those the use case says may see them.
 */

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
  photos: photos.map(presentPhoto(mediaUrl)),
  tourId: listing.tourId,
  ownerAgreementMediaId: listing.ownerAgreementMediaId,
  photographerId: listing.photographerId,
  publishedAt: instant(listing.publishedAt),
  closedAt: instant(listing.closedAt),
  createdBy: listing.createdBy,
  updatedBy: listing.updatedBy,
  version: listing.version,
  createdAt: listing.createdAt.toISOString(),
  updatedAt: listing.updatedAt.toISOString(),
  isSample: listing.isSample,
});

/** The name and whether they can still take houses; never the role or anything else of theirs. */
export const presentPhotographer = (photographer: Photographer): HousePhotographer => ({
  id: photographer.id,
  name: photographer.name,
  isAvailable: canTakeHouses(photographer),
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

/** A change as the use case built it: no value but the status and the prices is ever in it. */
export const presentHistoryEntry = (entry: ListingHistoryView): ListingHistoryEntry => ({
  id: entry.id,
  actor: entry.actor === null ? null : { id: entry.actor.id, name: entry.actor.name },
  action: entry.action,
  changes: [...entry.changes],
  at: entry.at.toISOString(),
});
