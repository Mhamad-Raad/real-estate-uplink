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
import { at, E164, geographyPoint, id, localized, timestamps, version } from './columns.ts';
import {
  currency,
  dealType,
  deedType,
  featureCode,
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
    sizeM2: integer('size_m2'),
    landM2: integer('land_m2'),
    floors: smallint(),
    floorNumber: smallint(),
    yearBuilt: smallint(),
    furnished: boolean(),
    features: featureCode()
      .array()
      .notNull()
      .default(sql`'{}'::feature_code[]`),
    deedType: deedType(),
    areaId: uuid().references(() => areas.id, { onDelete: 'restrict' }),
    location: geographyPoint(),
    // What the public sees and searches: the exact point, or the snapped one when the location is
    // hidden. Searching the exact point would let a shrinking map box find a hidden house.
    publicLocation: geographyPoint('public_location'),
    locationPrecision: locationPrecision().notNull().default('exact'),
    addressI18n: localized('address_i18n'),
    titleI18n: localized('title_i18n').notNull(),
    descriptionI18n: localized('description_i18n'),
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
    /** When it was sold or rented. */
    closedAt: at(),
    // The photographer this house is assigned to; photographers see and work on these only.
    photographerId: uuid().references(() => staff.id, { onDelete: 'set null' }),
    createdBy: uuid()
      .notNull()
      .references(() => staff.id, { onDelete: 'restrict' }),
    updatedBy: uuid().references(() => staff.id, { onDelete: 'restrict' }),
    // Sample content from Iteration 1, shown with a "Sample" badge and removed before launch.
    isSample: boolean().notNull().default(false),
    version: version(),
    ...timestamps(),
    deletedAt: at(),
  },
  (t) => [
    check('listings_prices_positive', sql`${t.officialPrice} > 0 and ${t.ourPrice} > 0`),
    check('listings_our_price_not_above_official', sql`${t.ourPrice} <= ${t.officialPrice}`),
    check('listings_installment_months_positive', sql`${t.installmentMonths} > 0`),
    check(
      'listings_amounts_not_negative',
      sql`${t.downPayment} >= 0 and ${t.monthlyPayment} >= 0 and ${t.deposit} >= 0`,
    ),
    check(
      'listings_public_location_with_location',
      sql`(${t.location} is null) = (${t.publicLocation} is null)`,
    ),
    check('listings_owner_phone_e164', sql`${t.ownerPhone} ~ ${sql.raw(`'${E164}'`)}`),
    index('listings_location_gist_idx').using('gist', t.location),
    index('listings_public_location_gist_idx').using('gist', t.publicLocation),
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
    index().on(t.createdBy),
    index().on(t.updatedBy),
    index().on(t.ownerAgreementMediaId),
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
  (t) => [index().on(t.listingId, t.changedAt), index().on(t.changedBy)],
);

export const listingScores = pgTable('listing_scores', {
  listingId: uuid()
    .primaryKey()
    .references(() => listings.id, { onDelete: 'cascade' }),
  hotScore: doublePrecision().notNull().default(0),
  computedAt: at().notNull().defaultNow(),
});
