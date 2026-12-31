import { z } from 'zod';
import {
  deedTypeSchema,
  featureCodeSchema,
  listingStatusSchema,
  locationPrecisionSchema,
  propertyTypeSchema,
} from '../shared/enums.ts';
import { pointSchema } from '../shared/geo.ts';
import { idSchema, instantSchema, listingCodeSchema, versionSchema } from '../shared/ids.ts';
import { amountSchema } from '../shared/money.ts';
import { phoneSchema } from '../shared/phone.ts';
import {
  i18nLineSchema,
  i18nParagraphSchema,
  lineSchema,
  paragraphSchema,
} from '../shared/text.ts';
import { factProblemCodes, factProblems, factsSchema } from './facts.ts';
import { PHOTO_LIMITS, photoSchema } from './photo.ts';
import { staffPriceSchema } from './price.ts';

export const LISTING_TEXT_LIMITS = {
  title: 120,
  description: 4000,
  address: 200,
  notes: 4000,
} as const;
export const MAX_FEATURED_RANK = 100;
/** The longest a Featured place is booked ahead, so a forgotten one cannot sit there for years. */
export const MAX_FEATURED_DAYS = 365;

/** Who owns the house. Staff only: customers contact Uplink, never the owner. */
export const listingOwnerSchema = z.strictObject({ name: lineSchema(100), phone: phoneSchema });

/** Featured until this moment, at this place in the Featured row (1 comes first). */
export const listingFeaturedSchema = z.strictObject({
  until: instantSchema,
  rank: z.int().min(1).max(MAX_FEATURED_RANK),
});

/** What staff write when they create or edit a house. */
const listingWriteShape = {
  propertyType: propertyTypeSchema,
  price: staffPriceSchema,
  facts: factsSchema,
  features: z.array(featureCodeSchema).max(featureCodeSchema.options.length),
  deedType: deedTypeSchema.optional(),
  areaId: idSchema,
  location: pointSchema,
  locationPrecision: locationPrecisionSchema,
  address: i18nLineSchema(LISTING_TEXT_LIMITS.address).optional(),
  title: i18nLineSchema(LISTING_TEXT_LIMITS.title),
  description: i18nParagraphSchema(LISTING_TEXT_LIMITS.description),
  owner: listingOwnerSchema,
  internalNotes: paragraphSchema(LISTING_TEXT_LIMITS.notes).optional(),
  featured: listingFeaturedSchema.nullable(),
};

type ListingWriteShape = {
  readonly propertyType: z.infer<typeof propertyTypeSchema>;
  readonly facts: z.infer<typeof factsSchema>;
  readonly features: readonly string[];
};

/** Rule codes for the house as a whole, beside the price and fact codes (in issue `params`). */
export const listingProblemCodes = ['feature_twice'] as const;
export type ListingProblemCode = (typeof listingProblemCodes)[number];

/**
 * Every rule the API names in `details.rule` when it refuses a house write with
 * `VALIDATION_FAILED`: the fact rules, the house rules, and the area, Featured and photographer
 * rules only the API can check.
 */
export const listingRuleCodes = [
  ...factProblemCodes,
  ...listingProblemCodes,
  'fact_out_of_range',
  'title_missing',
  'area_missing',
  'area_not_in_city',
  'area_archived',
  'featured_until_past',
  'featured_until_too_far',
  'featured_rank',
  'featured_not_on_market',
  'photographer_unavailable',
] as const;
export type ListingRuleCode = (typeof listingRuleCodes)[number];

const listingWriteRules = (listing: ListingWriteShape, context: z.RefinementCtx) => {
  for (const { code, path, message } of factProblems(listing.propertyType, listing.facts)) {
    context.addIssue({
      code: 'custom',
      path: ['facts', ...path],
      message,
      params: { problem: code },
      input: listing,
    });
  }
  if (new Set(listing.features).size !== listing.features.length) {
    context.addIssue({
      code: 'custom',
      path: ['features'],
      message: 'A feature is listed twice.',
      params: { problem: 'feature_twice' satisfies ListingProblemCode },
      input: listing,
    });
  }
};

export const listingWriteSchema = z.strictObject(listingWriteShape).superRefine(listingWriteRules);

/**
 * A listing as staff see it. Never sent to the public. The owner and the internal notes come only
 * to the roles that handle the deal (Owner, Admin, Agent); other roles get the house without them.
 */
export const staffListingSchema = z
  .strictObject({
    ...listingWriteShape,
    owner: listingOwnerSchema.optional(),
    id: idSchema,
    code: listingCodeSchema,
    status: listingStatusSchema,
    /** Our price in US cents at the current exchange rate, for filters across currencies. */
    priceUsdCents: amountSchema,
    photos: z.array(photoSchema).max(PHOTO_LIMITS.perListing),
    tourId: idSchema.nullable(),
    ownerAgreementMediaId: idSchema.nullable(),
    /** The photographer who works on this house and sees it; null when nobody does. */
    photographerId: idSchema.nullable(),
    publishedAt: instantSchema.nullable(),
    /** When it was sold or rented. */
    closedAt: instantSchema.nullable(),
    createdBy: idSchema,
    updatedBy: idSchema,
    version: versionSchema,
    createdAt: instantSchema,
    updatedAt: instantSchema,
    /** Sample content from Iteration 1, shown with a "Sample" badge until it is removed. */
    isSample: z.boolean(),
  })
  .superRefine(listingWriteRules);

export type ListingWrite = z.infer<typeof listingWriteSchema>;
export type StaffListing = z.infer<typeof staffListingSchema>;
export type ListingOwner = z.infer<typeof listingOwnerSchema>;

/** Staff add a house; it starts as a draft. */
export const createListingRequestSchema = z.strictObject({ listing: listingWriteSchema });

/** Staff edit a whole listing at once, with the version they read. */
export const saveListingRequestSchema = z.strictObject({
  version: versionSchema,
  listing: listingWriteSchema,
});
export const changeListingStatusRequestSchema = z.strictObject({
  version: versionSchema,
  status: listingStatusSchema,
});

/** Staff put the photos in a new order: every photo of the house, each once. */
export const reorderListingPhotosRequestSchema = z.strictObject({
  version: versionSchema,
  photoIds: z
    .array(idSchema)
    .max(PHOTO_LIMITS.perListing)
    .refine((ids) => new Set(ids).size === ids.length, { error: 'A photo is listed twice.' }),
});

/** Staff set the prices on their own, with the version they read. Every change is kept. */
export const setListingPricesRequestSchema = z.strictObject({
  version: versionSchema,
  price: staffPriceSchema,
});

/** Managers put a house in the Featured row, or move it there, until a time in the future. */
export const featureListingRequestSchema = z.strictObject({
  version: versionSchema,
  featured: listingFeaturedSchema,
});

/** Managers take a house out of the Featured row. */
export const unfeatureListingRequestSchema = z.strictObject({ version: versionSchema });

export type ListingFeatured = z.infer<typeof listingFeaturedSchema>;
export type SetListingPricesRequest = z.infer<typeof setListingPricesRequestSchema>;
export type FeatureListingRequest = z.infer<typeof featureListingRequestSchema>;
export type UnfeatureListingRequest = z.infer<typeof unfeatureListingRequestSchema>;
export type CreateListingRequest = z.infer<typeof createListingRequestSchema>;
export type SaveListingRequest = z.infer<typeof saveListingRequestSchema>;
export type ReorderListingPhotosRequest = z.infer<typeof reorderListingPhotosRequestSchema>;
export type ChangeListingStatusRequest = z.infer<typeof changeListingStatusRequestSchema>;
