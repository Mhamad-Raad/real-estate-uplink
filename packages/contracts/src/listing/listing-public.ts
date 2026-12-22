import { z } from 'zod';
import { AREA_NAME_LENGTH } from '../area.ts';
import {
  deedTypeSchema,
  featureCodeSchema,
  locationPrecisionSchema,
  propertyTypeSchema,
  publicListingStatusSchema,
} from '../shared/enums.ts';
import { APPROXIMATE_RADIUS_M, pointSchema } from '../shared/geo.ts';
import { idSchema, instantSchema, listingCodeSchema } from '../shared/ids.ts';
import { moneySchema } from '../shared/money.ts';
import { i18nLineSchema, i18nParagraphSchema } from '../shared/text.ts';
import { factsSchema } from './facts.ts';
import { LISTING_TEXT_LIMITS } from './listing-staff.ts';
import { PHOTO_LIMITS, photoSchema } from './photo.ts';
import { publicPriceSchema } from './price.ts';

/*
 * Public shapes are strict: a field that is not listed here, such as the owner's name or an internal
 * note, makes parsing fail, so tests catch a presenter that leaks one.
 */

export const listingAreaSchema = z.strictObject({
  id: idSchema,
  name: i18nLineSchema(AREA_NAME_LENGTH),
  cityId: idSchema,
  cityName: i18nLineSchema(AREA_NAME_LENGTH),
});

/** Exact, or snapped to a ~300 m grid with a circle around it. Never the real point when hidden. */
export const publicLocationSchema = z.discriminatedUnion('precision', [
  z.strictObject({ precision: z.literal('exact'), point: pointSchema }),
  z.strictObject({
    precision: z.literal('approximate'),
    point: pointSchema,
    radiusM: z.literal(APPROXIMATE_RADIUS_M),
  }),
]);

/** What a list, a carousel or the map's card shows. */
export const listingCardSchema = z.strictObject({
  id: idSchema,
  code: listingCodeSchema,
  status: publicListingStatusSchema,
  propertyType: propertyTypeSchema,
  title: i18nLineSchema(LISTING_TEXT_LIMITS.title),
  area: listingAreaSchema,
  coverPhoto: photoSchema,
  price: publicPriceSchema,
  facts: factsSchema.pick({ bedrooms: true, bathrooms: true, sizeM2: true }),
  hasTour: z.boolean(),
  isFeatured: z.boolean(),
  publishedAt: instantSchema,
  /** Sample content: apps show a "Sample" badge. */
  isSample: z.boolean(),
});

/** The house page. Still no owner, no notes, and no exact place when it is hidden. */
export const listingDetailSchema = z.strictObject({
  ...listingCardSchema.shape,
  photos: z.array(photoSchema).min(1).max(PHOTO_LIMITS.perListing),
  description: i18nParagraphSchema(LISTING_TEXT_LIMITS.description),
  /** Only when the exact location is shown; a street name would give a hidden house away. */
  address: i18nLineSchema(LISTING_TEXT_LIMITS.address).optional(),
  facts: factsSchema,
  features: z.array(featureCodeSchema),
  deedType: deedTypeSchema.optional(),
  location: publicLocationSchema,
  tour: z.strictObject({ sceneCount: z.int().min(1) }).nullable(),
});

/** A compact pin for the map; the app clusters them. */
export const mapPinSchema = z.strictObject({
  id: idSchema,
  code: listingCodeSchema,
  propertyType: propertyTypeSchema,
  point: pointSchema,
  precision: locationPrecisionSchema,
  price: moneySchema,
});

export type ListingArea = z.infer<typeof listingAreaSchema>;
export type PublicLocation = z.infer<typeof publicLocationSchema>;
export type ListingCard = z.infer<typeof listingCardSchema>;
export type ListingDetail = z.infer<typeof listingDetailSchema>;
export type MapPin = z.infer<typeof mapPinSchema>;
