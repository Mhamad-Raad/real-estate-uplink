import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgSequence,
  pgTable,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { areas } from './areas.ts';
import { at, geographyPoint, id, localized, timestamps, version } from './columns.ts';
import {
  currency,
  dealType,
  listingPriceField,
  listingStatus,
  locationPrecision,
  paymentType,
  propertyType,
  rentPeriod,
} from './enums.ts';
import { media } from './media.ts';
import { staff } from './staff.ts';

/** Numbers for listing codes (`UPL-0001`); the domain formats them. */
export const listingCodeSequence = pgSequence('listing_code_seq', { startWith: 1 });

/** Money in the smallest unit of `currency` (USD cents, whole IQD). */
const money = () => bigint({ mode: 'number' });
const PUBLISHED = sql`status = 'published' and deleted_at is null`;

export const listings = pgTable(
  'listings',
  {
    id: id(),
    code: text().notNull().unique(),
    status: listingStatus().notNull().default('draft'),
    propertyType: propertyType().notNull(),
    deal: dealType().notNull(),
    payment: paymentType(),
    currency: currency().notNull(),
    officialPrice: money(),
    ourPrice: money(),
    priceUsdCents: money(),
    downPayment: money(),
    monthlyPayment: money(),
    installmentMonths: smallint(),
    rentPeriod: rentPeriod(),
    deposit: money(),
    bedrooms: smallint(),
    bathrooms: smallint(),
    sizeM2: integer(),
    landM2: integer(),
    floors: smallint(),
    floorNumber: smallint(),
    yearBuilt: smallint(),
    furnished: boolean(),
    features: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    deedType: text(),
    areaId: uuid().references(() => areas.id, { onDelete: 'restrict' }),
    location: geographyPoint(),
    locationPrecision: locationPrecision().notNull().default('exact'),
    addressI18n: localized(),
    titleI18n: localized().notNull(),
    descriptionI18n: localized(),
    searchText: text().notNull().default(''),
    // Private: shown to staff only, never in public responses.
    ownerName: text(),
    ownerPhone: text(),
    internalNotes: text(),
    ownerAgreementMediaId: uuid().references((): AnyPgColumn => media.id, {
      onDelete: 'set null',
    }),
    featuredUntil: at(),
    featuredRank: integer(),
    publishedAt: at(),
    soldAt: at(),
    // The photographer this house is assigned to; photographers see and work on these only.
    photographerId: uuid().references(() => staff.id, { onDelete: 'set null' }),
    createdBy: uuid()
      .notNull()
      .references(() => staff.id, { onDelete: 'restrict' }),
    updatedBy: uuid().references(() => staff.id, { onDelete: 'restrict' }),
    version: version(),
    ...timestamps(),
    deletedAt: at(),
  },
  (t) => [
    check('listings_prices_positive', sql`${t.officialPrice} > 0 and ${t.ourPrice} > 0`),
    check('listings_our_price_not_above_official', sql`${t.ourPrice} <= ${t.officialPrice}`),
    check('listings_installment_months_positive', sql`${t.installmentMonths} > 0`),
    index('listings_location_gist_idx').using('gist', t.location),
    index('listings_search_text_trgm_idx').using('gin', t.searchText.op('gin_trgm_ops')),
    index('listings_published_filters_idx')
      .on(t.deal, t.payment, t.propertyType, t.areaId, t.priceUsdCents)
      .where(PUBLISHED),
    index('listings_published_newest_idx').on(t.publishedAt.desc()).where(PUBLISHED),
    index('listings_published_price_idx').on(t.priceUsdCents).where(PUBLISHED),
    index('listings_featured_idx')
      .on(t.featuredRank)
      .where(sql`featured_until is not null`),
    index().on(t.areaId),
    index().on(t.status),
    index().on(t.photographerId),
  ],
);

export const listingPrices = pgTable(
  'listing_prices',
  {
    id: id(),
    listingId: uuid()
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    field: listingPriceField().notNull(),
    oldValue: money(),
    newValue: money(),
    currency: currency().notNull(),
    changedBy: uuid()
      .notNull()
      .references(() => staff.id, { onDelete: 'restrict' }),
    changedAt: at().notNull().defaultNow(),
  },
  (t) => [index().on(t.listingId, t.changedAt)],
);

export const listingScores = pgTable('listing_scores', {
  listingId: uuid()
    .primaryKey()
    .references(() => listings.id, { onDelete: 'cascade' }),
  hotScore: doublePrecision().notNull().default(0),
  computedAt: at().notNull().defaultNow(),
});
