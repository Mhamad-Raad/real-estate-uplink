import type { listings } from '@uplink/db';
import type { Listing } from '../domain/listing.ts';
import type { Facts } from '../domain/listing-facts.ts';
import type { ListingPrice, PriceTerms } from '../domain/listing-price.ts';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { ListingRow } from '../application/ports.ts';

type Row = typeof listings.$inferSelect;
type Insert = typeof listings.$inferInsert;

/** What the other modules own on a house, read with the row: photos, tour and agreement. */
export type OwnedElsewhere = {
  readonly photoIds: readonly string[];
  readonly tourId: string | null;
  readonly ownerAgreementMediaId: string | null;
};

/** A row the checks let through always has these; anything else is a broken database. */
export const broken = (what: string): never => {
  throw new Error(`Listing row is broken: ${what}`);
};

/** The columns a price is read from. */
export type PriceColumns = Pick<
  Row,
  | 'currency'
  | 'officialPrice'
  | 'ourPrice'
  | 'deal'
  | 'payment'
  | 'downPayment'
  | 'monthlyPayment'
  | 'installmentMonths'
  | 'rentPeriod'
  | 'deposit'
>;

/** The columns the facts are read from. */
export type FactsColumns = Pick<
  Row,
  | 'bedrooms'
  | 'bathrooms'
  | 'sizeM2'
  | 'landM2'
  | 'floors'
  | 'floorNumber'
  | 'yearBuilt'
  | 'furnished'
>;

const termsOf = (row: PriceColumns): PriceTerms => {
  if (row.deal === 'rent') {
    return {
      kind: 'rent',
      period: row.rentPeriod ?? broken('rent without a period'),
      deposit: row.deposit ?? undefined,
    };
  }
  if (row.payment === 'installments') {
    return {
      kind: 'installments',
      downPayment: row.downPayment ?? broken('plan without a down payment'),
      monthlyPayment: row.monthlyPayment ?? broken('plan without a monthly payment'),
      months: row.installmentMonths ?? broken('plan without months'),
    };
  }
  return { kind: 'cash' };
};

export const priceOf = (row: PriceColumns): ListingPrice => ({
  currency: row.currency,
  official: row.officialPrice,
  ours: row.ourPrice,
  terms: termsOf(row),
});

export const factsOf = (row: FactsColumns): Facts => ({
  bedrooms: row.bedrooms ?? undefined,
  bathrooms: row.bathrooms ?? undefined,
  sizeM2: row.sizeM2,
  landM2: row.landM2 ?? undefined,
  floors: row.floors ?? undefined,
  floorNumber: row.floorNumber ?? undefined,
  yearBuilt: row.yearBuilt ?? undefined,
  furnished: row.furnished,
});

const featuredOf = ({ featuredUntil, featuredRank }: Row) =>
  featuredUntil === null || featuredRank === null
    ? null
    : { until: featuredUntil, rank: featuredRank };

/** The house of a row, with what the media and tours modules keep for it. */
export const listingOf = (row: Row, owned: OwnedElsewhere): Listing => ({
  id: row.id,
  code: row.code,
  status: row.status,
  propertyType: row.propertyType,
  price: priceOf(row),
  priceUsdCents: row.priceUsdCents,
  facts: factsOf(row),
  features: row.features,
  deedType: row.deedType ?? undefined,
  areaId: row.areaId,
  location: { lat: row.location.lat, lng: row.location.lng },
  locationPrecision: row.locationPrecision,
  address: row.addressI18n ?? undefined,
  title: row.titleI18n,
  description: row.descriptionI18n,
  owner: { name: row.ownerName, phone: row.ownerPhone },
  internalNotes: row.internalNotes ?? undefined,
  featured: featuredOf(row),
  photoIds: owned.photoIds,
  tourId: owned.tourId,
  ownerAgreementMediaId: owned.ownerAgreementMediaId,
  photographerId: row.photographerId,
  publishedAt: row.publishedAt,
  closedAt: row.closedAt,
  createdBy: row.createdBy,
  updatedBy: row.updatedBy,
  version: row.version,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  isSample: row.isSample,
});

const termsColumns = (terms: PriceTerms) => {
  const none = {
    downPayment: null,
    monthlyPayment: null,
    installmentMonths: null,
    rentPeriod: null,
    deposit: null,
  };
  switch (terms.kind) {
    case 'cash':
      return none;
    case 'installments':
      return {
        ...none,
        downPayment: terms.downPayment,
        monthlyPayment: terms.monthlyPayment,
        installmentMonths: terms.months,
      };
    case 'rent':
      return { ...none, rentPeriod: terms.period, deposit: terms.deposit ?? null };
    default:
      return assertNever(terms);
  }
};

/**
 * The columns the listings use cases write: details, price, Featured place, photographer, status
 * and its times, the derived columns and the stamp. Never the photos, tour or agreement, which
 * other modules own, nor what a house keeps from its creation.
 */
export const writableColumns = ({ listing, derived }: ListingRow) => {
  const { facts, price, featured } = listing;
  return {
    status: listing.status,
    propertyType: listing.propertyType,
    deal: derived.deal,
    payment: derived.payment,
    currency: price.currency,
    officialPrice: price.official,
    ourPrice: price.ours,
    priceUsdCents: listing.priceUsdCents,
    ...termsColumns(price.terms),
    bedrooms: facts.bedrooms ?? null,
    bathrooms: facts.bathrooms ?? null,
    sizeM2: facts.sizeM2,
    landM2: facts.landM2 ?? null,
    floors: facts.floors ?? null,
    floorNumber: facts.floorNumber ?? null,
    yearBuilt: facts.yearBuilt ?? null,
    furnished: facts.furnished,
    features: [...listing.features],
    deedType: listing.deedType ?? null,
    areaId: listing.areaId,
    location: { lng: listing.location.lng, lat: listing.location.lat },
    publicLocation: { lng: derived.publicLocation.lng, lat: derived.publicLocation.lat },
    locationPrecision: listing.locationPrecision,
    addressI18n: listing.address ?? null,
    titleI18n: listing.title,
    descriptionI18n: listing.description,
    searchText: derived.searchText,
    ownerName: listing.owner.name,
    ownerPhone: listing.owner.phone,
    internalNotes: listing.internalNotes ?? null,
    featuredUntil: featured?.until ?? null,
    featuredRank: featured?.rank ?? null,
    photographerId: listing.photographerId,
    publishedAt: listing.publishedAt,
    closedAt: listing.closedAt,
    updatedBy: listing.updatedBy,
    updatedAt: listing.updatedAt,
    version: listing.version,
  } satisfies Partial<Insert>;
};

/** A new house: everything it is written with, its code and creation stamp included. */
export const newRowOf = (row: ListingRow): Insert => ({
  ...writableColumns(row),
  id: row.listing.id,
  code: row.listing.code,
  createdBy: row.listing.createdBy,
  createdAt: row.listing.createdAt,
  isSample: row.listing.isSample,
});
