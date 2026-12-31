import type { Facts } from '../listing/facts.ts';
import type { StaffListing } from '../listing/listing-staff.ts';
import type { PriceTerms } from '../listing/price.ts';
import type {
  Currency,
  FeatureCode,
  ListingStatus,
  LocationPrecision,
  PropertyType,
  RentPeriod,
} from '../shared/enums.ts';
import { UNITS_PER_WHOLE, toUsdCents } from '../shared/money.ts';
import type { I18nText } from '../shared/text.ts';
import type { Point } from '../shared/geo.ts';
import { samplePhoto } from './media.ts';
import { daysAfter, daysBefore, sampleId, seededRandom, seedFrom } from './random.ts';

/** Amounts in whole dollars or dinars, as people say them. */
export type SampleTerms =
  | { readonly kind: 'cash' }
  | {
      readonly kind: 'installments';
      readonly downPayment: number;
      readonly monthlyPayment: number;
      readonly months: number;
    }
  | { readonly kind: 'rent'; readonly period: RentPeriod; readonly deposit?: number };

/** One hand-written sample house. */
export type ListingRow = {
  readonly number: number;
  readonly area: string;
  readonly type: PropertyType;
  readonly currency: Currency;
  readonly official: number;
  readonly ours: number;
  readonly terms: SampleTerms;
  readonly facts: Facts;
  readonly features: readonly FeatureCode[];
  readonly title: I18nText;
  readonly description: I18nText;
  readonly status?: ListingStatus;
  readonly precision?: LocationPrecision;
  readonly tourRooms?: 3 | 4;
  readonly featuredRank?: number;
  readonly hotScore: number;
  readonly daysAgo: number;
};

export type SampleContext = {
  readonly now: Date;
  readonly usdToIqd: number;
  readonly centroid: (areaKey: string) => Point;
  readonly staffIds: readonly [string, ...string[]];
};

const minor = (amount: number, currency: Currency) => amount * UNITS_PER_WHOLE[currency];

const terms = (row: ListingRow): PriceTerms => {
  const { terms: sample, currency } = row;
  switch (sample.kind) {
    case 'cash':
      return { kind: 'cash' };
    case 'installments':
      return {
        kind: 'installments',
        downPayment: minor(sample.downPayment, currency),
        monthlyPayment: minor(sample.monthlyPayment, currency),
        months: sample.months,
      };
    case 'rent':
      return {
        kind: 'rent',
        period: sample.period,
        ...(sample.deposit !== undefined && { deposit: minor(sample.deposit, currency) }),
      };
  }
};

/** A few hundred metres from the neighbourhood centre, the same every time. */
export const placeNear = ({ lat, lng }: Point, key: string): Point => {
  const random = seededRandom(seedFrom(key));
  return {
    lat: Number((lat + (random() - 0.5) * 0.01).toFixed(6)),
    lng: Number((lng + (random() - 0.5) * 0.01).toFixed(6)),
  };
};

export const sampleCode = (number: number) => `UPL-${String(number).padStart(4, '0')}`;
export const sampleListingId = (number: number) => sampleId(`listing:${String(number)}`);
export const sampleTourId = (number: number) => sampleId(`tour:${sampleCode(number)}`);

const isClosed = (status: ListingStatus) => status === 'sold' || status === 'rented';
const isListed = (status: ListingStatus) =>
  status === 'published' || status === 'reserved' || isClosed(status);

/** The staff view of a sample house, built from its row. */
export const listingFromRow = (row: ListingRow, context: SampleContext): StaffListing => {
  const { now, staffIds } = context;
  const status = row.status ?? 'published';
  const code = sampleCode(row.number);
  const ours = minor(row.ours, row.currency);
  const createdAt = daysBefore(now, row.daysAgo + 3);
  const agent = staffIds[row.number % staffIds.length] ?? staffIds[0];
  return {
    id: sampleListingId(row.number),
    code,
    status,
    propertyType: row.type,
    price: {
      currency: row.currency,
      official: minor(row.official, row.currency),
      ours,
      terms: terms(row),
    },
    priceUsdCents: toUsdCents({ amount: ours, currency: row.currency }, context.usdToIqd),
    facts: row.facts,
    features: [...row.features],
    areaId: sampleId(`area:${row.area}`),
    location: placeNear(context.centroid(row.area), code),
    locationPrecision: row.precision ?? 'exact',
    title: row.title,
    description: row.description,
    owner: {
      name: `Sample Owner ${String(row.number)}`,
      phone: `+9647500000${String(200 + (row.number % 800))}`,
    },
    ...(row.number % 3 === 0 && {
      internalNotes: 'Sample note: the owner prefers calls after 4 pm.',
    }),
    featured:
      row.featuredRank === undefined ? null : { until: daysAfter(now, 14), rank: row.featuredRank },
    photos: Array.from({ length: 6 }, (_, index) => samplePhoto(code, index, row.number)),
    tourId: row.tourRooms === undefined ? null : sampleTourId(row.number),
    ownerAgreementMediaId: status === 'draft' ? null : sampleId(`agreement:${code}`),
    photographerId: null,
    publishedAt: isListed(status) ? daysBefore(now, row.daysAgo) : null,
    closedAt: isClosed(status) ? daysBefore(now, Math.max(0, row.daysAgo - 5)) : null,
    createdBy: agent,
    updatedBy: agent,
    version: 1,
    createdAt,
    updatedAt: daysBefore(now, row.daysAgo),
    isSample: true,
  };
};
