import { z } from 'zod';
import {
  dealSchema,
  featureCodeSchema,
  paymentSchema,
  propertyTypeSchema,
  rentPeriodSchema,
} from '../shared/enums.ts';
import { bboxSchema } from '../shared/geo.ts';
import { idSchema } from '../shared/ids.ts';
import { amountSchema } from '../shared/money.ts';
import { lineSchema } from '../shared/text.ts';
import { FACT_LIMITS } from './facts.ts';

export const listingSortSchema = z.enum(['newest', 'price_asc', 'price_desc', 'hot']);
export const SEARCH_TEXT_LENGTH = 100;
export const MAX_FILTER_AREAS = 50;

const rangeSchema = (value: z.ZodInt) =>
  z
    .strictObject({ min: value.optional(), max: value.optional() })
    .refine(({ min, max }) => min === undefined || max === undefined || min <= max, {
      error: 'The lowest value must not be above the highest.',
    });

/** Every filter except the city and the map box, as a home section stores it. Prices are US cents. */
const filterShape = {
  deal: dealSchema.optional(),
  payment: paymentSchema.optional(),
  propertyTypes: z
    .array(propertyTypeSchema)
    .min(1)
    .max(propertyTypeSchema.options.length)
    .optional(),
  areaIds: z.array(idSchema).min(1).max(MAX_FILTER_AREAS).optional(),
  priceUsdCents: rangeSchema(amountSchema).optional(),
  downPaymentMaxUsdCents: amountSchema.optional(),
  monthlyMaxUsdCents: amountSchema.optional(),
  rentPeriod: rentPeriodSchema.optional(),
  bedroomsMin: z.int().min(0).max(FACT_LIMITS.rooms).optional(),
  bathroomsMin: z.int().min(0).max(FACT_LIMITS.rooms).optional(),
  sizeM2: rangeSchema(z.int().min(0).max(FACT_LIMITS.sizeM2)).optional(),
  furnished: z.boolean().optional(),
  /** Houses that have every one of these. */
  features: z.array(featureCodeSchema).min(1).max(featureCodeSchema.options.length).optional(),
  hasTour: z.literal(true).optional(),
  q: lineSchema(SEARCH_TEXT_LENGTH).optional(),
  sort: listingSortSchema.default('newest'),
};

type FilterShape = {
  readonly deal?: z.infer<typeof dealSchema> | undefined;
  readonly payment?: z.infer<typeof paymentSchema> | undefined;
  readonly downPaymentMaxUsdCents?: number | undefined;
  readonly monthlyMaxUsdCents?: number | undefined;
  readonly rentPeriod?: z.infer<typeof rentPeriodSchema> | undefined;
};

export type FilterProblem = { readonly path: readonly string[]; readonly message: string };

/**
 * Filters that cannot go together (DESIGN §3.5): a payment plan only for sales, installment
 * amounts only with installments, and a rent period only for rentals.
 */
export const filterProblems = (filters: FilterShape): FilterProblem[] => [
  ...(filters.payment !== undefined && filters.deal !== 'sale'
    ? [{ path: ['payment'], message: 'Payment applies to sales only.' }]
    : []),
  ...(['downPaymentMaxUsdCents', 'monthlyMaxUsdCents'] as const)
    .filter((key) => filters[key] !== undefined && filters.payment !== 'installments')
    .map((key) => ({ path: [key], message: 'This filter needs installments.' })),
  ...(filters.rentPeriod !== undefined && filters.deal !== 'rent'
    ? [{ path: ['rentPeriod'], message: 'The rent period applies to rentals only.' }]
    : []),
];

const addFilterProblems = (filters: FilterShape, context: z.RefinementCtx) => {
  for (const { path, message } of filterProblems(filters)) {
    context.addIssue({ code: 'custom', path: [...path], message, input: filters });
  }
};

export const savedFilterSchema = z.strictObject(filterShape).superRefine(addFilterProblems);

/** A search: one city at a time (PLAN §9), then any of the filters. */
export const listingFiltersSchema = z
  .strictObject({ cityId: idSchema, bbox: bboxSchema.optional(), ...filterShape })
  .superRefine(addFilterProblems);

export type ListingSort = z.infer<typeof listingSortSchema>;
export type SavedFilter = z.infer<typeof savedFilterSchema>;
/** Filters after parsing, with the sort filled in. */
export type ListingFilters = z.infer<typeof listingFiltersSchema>;
/** Filters as a screen builds them; the sort may be left out. */
export type ListingFiltersInput = z.input<typeof listingFiltersSchema>;
