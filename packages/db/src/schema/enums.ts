import {
  areaKindSchema,
  currencySchema,
  dealSchema,
  deedTypeSchema,
  featureCodeSchema,
  homeSectionLayoutSchema,
  homeSectionTypeSchema,
  leadChannelSchema,
  leadStatusSchema,
  listingStatusSchema,
  localeSchema,
  locationPrecisionSchema,
  mediaFailureSchema,
  mediaKindSchema,
  mediaStatusSchema,
  paymentSchema,
  preferredTimeSchema,
  propertyTypeSchema,
  rentPeriodSchema,
  staffRoleSchema,
  submissionStatusSchema,
  tourImportStatusSchema,
  tourStatusSchema,
} from '@uplink/contracts';
import { pgEnum } from 'drizzle-orm/pg-core';

/** The values of a contracts enum, in its order, as Postgres enums need them. */
const valuesOf = <T extends string>(schema: { readonly options: readonly T[] }): [T, ...T[]] => {
  const [first, ...rest] = schema.options;
  if (first === undefined) throw new Error('An enum needs at least one value.');
  return [first, ...rest];
};

// Values shared with the apps come from packages/contracts, so the two cannot drift. Adding a
// value there needs a migration here (`pnpm --filter @uplink/db generate`); CI fails until it has one.
export const staffRole = pgEnum('staff_role', valuesOf(staffRoleSchema));
export const listingStatus = pgEnum('listing_status', valuesOf(listingStatusSchema));
export const propertyType = pgEnum('property_type', valuesOf(propertyTypeSchema));
export const dealType = pgEnum('deal_type', valuesOf(dealSchema));
export const paymentType = pgEnum('payment_type', valuesOf(paymentSchema));
export const currency = pgEnum('currency', valuesOf(currencySchema));
export const rentPeriod = pgEnum('rent_period', valuesOf(rentPeriodSchema));
export const locationPrecision = pgEnum('location_precision', valuesOf(locationPrecisionSchema));
export const deedType = pgEnum('deed_type', valuesOf(deedTypeSchema));
export const featureCode = pgEnum('feature_code', valuesOf(featureCodeSchema));
export const tourStatus = pgEnum('tour_status', valuesOf(tourStatusSchema));
export const tourImportStatus = pgEnum('tour_import_status', valuesOf(tourImportStatusSchema));
export const submissionStatus = pgEnum('submission_status', valuesOf(submissionStatusSchema));
export const leadChannel = pgEnum('lead_channel', valuesOf(leadChannelSchema));
export const leadStatus = pgEnum('lead_status', valuesOf(leadStatusSchema));
export const preferredTime = pgEnum('preferred_time', valuesOf(preferredTimeSchema));
export const locale = pgEnum('locale', valuesOf(localeSchema));
export const homeSectionType = pgEnum('home_section_type', valuesOf(homeSectionTypeSchema));
export const homeSectionLayout = pgEnum('home_section_layout', valuesOf(homeSectionLayoutSchema));
export const areaKind = pgEnum('area_kind', valuesOf(areaKindSchema));

// Server-only values: no app sends or reads these.
export const listingPriceField = pgEnum('listing_price_field', [
  'official_price',
  'our_price',
  'down_payment',
  'monthly_payment',
  'installment_months',
  'deposit',
]);
export const mediaKind = pgEnum('media_kind', valuesOf(mediaKindSchema));
export const mediaStatus = pgEnum('media_status', valuesOf(mediaStatusSchema));
export const mediaFailure = pgEnum('media_failure', valuesOf(mediaFailureSchema));
export const eventType = pgEnum('event_type', [
  'view',
  'tour_open',
  'save',
  'share',
  'call_tap',
  'whatsapp_tap',
]);
