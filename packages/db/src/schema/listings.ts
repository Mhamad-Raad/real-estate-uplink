import { publicListingStatusSchema } from '@uplink/contracts';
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
const PUBLIC_STATUSES = publicListingStatusSchema.options.map((status) => `'${status}'`).join(', ');
/** The houses customers can see; public queries repeat it word for word to use these indexes. */
const PUBLIC = sql`status in (${sql.raw(PUBLIC_STATUSES)}) and deleted_at is null`;
const NOT_DELETED = sql`deleted_at is null`;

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
    officialPrice: money().notNull(),
    ourPrice: money().notNull(),
    priceUsdCents: money().notNull(),
    downPayment: money(),
    monthlyPayment: money(),
    installmentMonths: smallint(),
    rentPeriod: rentPeriod(),
    deposit: money(),
    bedrooms: smallint(),
    bathrooms: smallint(),
    sizeM2: integer('size_m2').notNull(),
    landM2: integer('land_m2'),
    floors: smallint(),
    floorNumber: smallint(),
    yearBuilt: smallint(),
    furnished: boolean().notNull(),
    features: featureCode()
      .array()
      .notNull()
      .default(sql`'{}'::feature_code[]`),
    deedType: deedType(),
    areaId: uuid()
      .notNull()
      .references(() => areas.id, { onDelete: 'restrict' }),
    location: geographyPoint().notNull(),
    // What the public sees and searches: the exact point, or the snapped one when the location is
    // hidden. Searching the exact point would let a shrinking map box find a hidden house.
    publicLocation: geographyPoint('public_location').notNull(),
    locationPrecision: locationPrecision().notNull().default('exact'),
    addressI18n: localized('address_i18n'),
    titleI18n: localized('title_i18n').notNull(),
    descriptionI18n: localized('description_i18n').notNull(),
    searchText: text().notNull().default(''),
    // Private: shown to staff only, never in public responses.
    ownerName: text().notNull(),
    ownerPhone: text().notNull(),
    internalNotes: text(),
    // A house's agreement is replaced first, never cleared by deleting the document.
    ownerAgreementMediaId: uuid().references((): AnyPgColumn => media.id, {
      onDelete: 'restrict',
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
    updatedBy: uuid()
      .notNull()
      .references(() => staff.id, { onDelete: 'restrict' }),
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
    // The derived columns agree with the terms: a rent has a period and no payment plan, a plan
    // has all three of its amounts, and only a rent has a deposit.
    check(
      'listings_terms_match_deal',
      sql`(${t.deal} = 'rent') = (${t.rentPeriod} is not null) and (${t.deal} = 'rent') = (${t.payment} is null)`,
    ),
    check(
      'listings_installments_complete',
      sql`(${t.payment} is not distinct from 'installments') = (${t.downPayment} is not null and ${t.monthlyPayment} is not null and ${t.installmentMonths} is not null)`,
    ),
    check('listings_deposit_only_rent', sql`${t.deposit} is null or ${t.deal} = 'rent'`),
    check('listings_installment_months_max', sql`${t.installmentMonths} <= 360`),
    check(
      'listings_featured_complete',
      sql`(${t.featuredUntil} is null) = (${t.featuredRank} is null)`,
    ),
    // A shown place is the real one; a hidden one is snapped by the API, never stored as it is.
    check(
      'listings_public_location_exact',
      sql`${t.locationPrecision} = 'approximate' or ST_Equals(${t.location}::geometry, ${t.publicLocation}::geometry)`,
    ),
    check('listings_owner_phone_e164', sql`${t.ownerPhone} ~ ${sql.raw(`'${E164}'`)}`),
    index('listings_location_gist_idx').using('gist', t.location),
    // The map box is flat (degrees), as the app draws it, so it searches the flat shape of the point.
    index('listings_public_map_idx')
      .using('gist', sql`(public_location::geometry)`)
      .where(PUBLIC),
    index('listings_search_text_trgm_idx').using('gin', t.searchText.op('gin_trgm_ops')),
    index('listings_public_filters_idx')
      .on(t.deal, t.payment, t.propertyType, t.areaId, t.priceUsdCents)
      .where(PUBLIC),
    // Newest first, then by code. `nullsFirst` is what a plain `desc` means in a query.
    index('listings_public_newest_idx').on(t.publishedAt.desc().nullsFirst(), t.code).where(PUBLIC),
    index('listings_public_price_idx').on(t.priceUsdCents).where(PUBLIC),
    index('listings_featured_idx')
      .on(t.featuredRank)
      .where(sql`featured_until is not null`),
    index().on(t.areaId),
    index().on(t.status),
    index().on(t.photographerId),
    index().on(t.createdBy),
    index().on(t.updatedBy),
    index().on(t.ownerAgreementMediaId),
    // The staff Houses table: by last change, also within a status, and by price. Ascending, as
    // Postgres reads them backwards for a plain `desc`; `.desc()` here would put nulls last, which
    // that order does not match, so every page would sort all houses.
    index('listings_staff_updated_idx').on(t.updatedAt, t.id).where(NOT_DELETED),
    index('listings_staff_status_updated_idx').on(t.status, t.updatedAt, t.id).where(NOT_DELETED),
    index('listings_staff_price_idx').on(t.priceUsdCents, t.id).where(NOT_DELETED),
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
    // The basis of the amounts: a monthly rent of 900 and a yearly one are different prices.
    deal: dealType().notNull(),
    rentPeriod: rentPeriod(),
    changedBy: uuid()
      .notNull()
      .references(() => staff.id, { onDelete: 'restrict' }),
    changedAt: at().notNull().defaultNow(),
  },
  (t) => [
    check(
      'listing_prices_period_only_rent',
      sql`(${t.deal} = 'rent') = (${t.rentPeriod} is not null)`,
    ),
    index().on(t.listingId, t.changedAt),
    index().on(t.changedBy),
  ],
);

export const listingScores = pgTable('listing_scores', {
  listingId: uuid()
    .primaryKey()
    .references(() => listings.id, { onDelete: 'cascade' }),
  hotScore: doublePrecision().notNull().default(0),
  computedAt: at().notNull().defaultNow(),
});
