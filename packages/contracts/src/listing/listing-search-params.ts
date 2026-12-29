import { z } from 'zod';
import {
  dealSchema,
  paymentSchema,
  propertyTypeSchema,
  featureCodeSchema,
  rentPeriodSchema,
} from '../shared/enums.ts';
import type { Bbox } from '../shared/geo.ts';
import { idSchema } from '../shared/ids.ts';
import {
  type PageQuery,
  type PageRequest,
  pageQueryOf,
  pageQuerySchema,
} from '../shared/pagination.ts';
import { lineSchema } from '../shared/text.ts';
import {
  type ListingFilters,
  listingFiltersSchema,
  type ListingFiltersInput,
  listingSortSchema,
  MAX_FILTER_AREAS,
  SEARCH_TEXT_LENGTH,
} from './filters.ts';

const UUID_LENGTH = 36;

/** A whole number in a URL. Empty is refused: read as a number it would mean 0. */
const wholeParam = z.string().regex(/^\d{1,14}$/);
const listParam = (maxLength: number) => z.string().min(1).max(maxLength);

const filterParams = z.object({
  cityId: idSchema,
  /** `west,south,east,north` in degrees. */
  bbox: z.string().min(1).max(120).optional(),
  deal: dealSchema.optional(),
  payment: paymentSchema.optional(),
  /** Lists are separated by commas, as in `house,farm`. */
  propertyTypes: listParam(propertyTypeSchema.options.join(',').length).optional(),
  areaIds: listParam(MAX_FILTER_AREAS * (UUID_LENGTH + 1)).optional(),
  /** Prices are US cents. */
  priceMin: wholeParam.optional(),
  priceMax: wholeParam.optional(),
  downPaymentMax: wholeParam.optional(),
  monthlyMax: wholeParam.optional(),
  rentPeriod: rentPeriodSchema.optional(),
  bedroomsMin: wholeParam.optional(),
  bathroomsMin: wholeParam.optional(),
  sizeMin: wholeParam.optional(),
  sizeMax: wholeParam.optional(),
  furnished: z.enum(['true', 'false']).optional(),
  features: listParam(featureCodeSchema.options.join(',').length).optional(),
  hasTour: z.literal('true').optional(),
  q: lineSchema(SEARCH_TEXT_LENGTH).optional(),
  sort: listingSortSchema.optional(),
});

type FilterParams = z.infer<typeof filterParams>;

/** An empty part is no number, although `Number('')` says 0. */
const degreesOf = (part: string | undefined) =>
  part === undefined || part.trim() === '' ? Number.NaN : Number(part);

const bboxOf = (text: string): Bbox => {
  const parts = text.split(',');
  const [west, south, east, north] = parts.length === 4 ? parts : [];
  return {
    west: degreesOf(west),
    south: degreesOf(south),
    east: degreesOf(east),
    north: degreesOf(north),
  };
};

const numberOf = (text: string | undefined) => (text === undefined ? undefined : Number(text));

const rangeOf = (min: string | undefined, max: string | undefined) =>
  min === undefined && max === undefined ? undefined : { min: numberOf(min), max: numberOf(max) };

/** The filters the params say, not checked yet. */
const filtersOf = (params: FilterParams) => ({
  cityId: params.cityId,
  bbox: params.bbox === undefined ? undefined : bboxOf(params.bbox),
  deal: params.deal,
  payment: params.payment,
  propertyTypes: params.propertyTypes?.split(','),
  areaIds: params.areaIds?.split(','),
  priceUsdCents: rangeOf(params.priceMin, params.priceMax),
  downPaymentMaxUsdCents: numberOf(params.downPaymentMax),
  monthlyMaxUsdCents: numberOf(params.monthlyMax),
  rentPeriod: params.rentPeriod,
  bedroomsMin: numberOf(params.bedroomsMin),
  bathroomsMin: numberOf(params.bathroomsMin),
  sizeM2: rangeOf(params.sizeMin, params.sizeMax),
  furnished: params.furnished === undefined ? undefined : params.furnished === 'true',
  features: params.features?.split(','),
  hasTour: params.hasTour === undefined ? undefined : true,
  q: params.q,
  sort: params.sort,
});

/** The filters' own rules (ranges, what goes together, known codes) hold in a URL too. */
const checkFilters = (params: FilterParams, context: z.RefinementCtx) => {
  const checked = listingFiltersSchema.safeParse(filtersOf(params));
  for (const { path, message } of checked.error?.issues ?? []) {
    context.addIssue({ code: 'custom', path, message, input: params });
  }
};

/**
 * `GET /v1/public/map-pins` in a URL: the filters of `listingFiltersSchema`, flat and as text.
 * Not strict: an older or newer app may send other parameters, which are ignored.
 */
export const mapPinSearchParamsSchema = filterParams.superRefine(checkFilters);

/** `GET /v1/public/listings` in a URL: the same filters, and the page. */
export const listingSearchParamsSchema = z
  .object({ ...filterParams.shape, ...pageQuerySchema.shape })
  .superRefine(checkFilters);

export type MapPinSearchParams = z.infer<typeof mapPinSearchParamsSchema>;
export type ListingSearchParams = z.infer<typeof listingSearchParamsSchema>;

/** The checked filters of parsed params, with the sort filled in. */
export const listingFiltersOf = (params: MapPinSearchParams): ListingFilters =>
  listingFiltersSchema.parse(filtersOf(params));

/** The filters and the page of parsed search params, as the API's use cases take them. */
export const listingSearchRequestOf = (
  params: ListingSearchParams,
): { filters: ListingFilters; page: PageQuery } => {
  const { cursor, limit } = params;
  return {
    filters: listingFiltersOf(params),
    page: { ...(cursor !== undefined && { cursor }), ...(limit !== undefined && { limit }) },
  };
};

const bboxParam = ({ west, south, east, north }: Bbox) => [west, south, east, north].join(',');

/** The query values of a search, to put in a URL. */
export const listingSearchParams = (
  filters: ListingFiltersInput,
  page: PageRequest = {},
): Record<string, string> => {
  const { bbox, priceUsdCents: price, sizeM2: size } = filters;
  const values = {
    cityId: filters.cityId,
    bbox: bbox && bboxParam(bbox),
    deal: filters.deal,
    payment: filters.payment,
    propertyTypes: filters.propertyTypes?.join(','),
    areaIds: filters.areaIds?.join(','),
    priceMin: price?.min,
    priceMax: price?.max,
    downPaymentMax: filters.downPaymentMaxUsdCents,
    monthlyMax: filters.monthlyMaxUsdCents,
    rentPeriod: filters.rentPeriod,
    bedroomsMin: filters.bedroomsMin,
    bathroomsMin: filters.bathroomsMin,
    sizeMin: size?.min,
    sizeMax: size?.max,
    furnished: filters.furnished,
    features: filters.features?.join(','),
    hasTour: filters.hasTour,
    q: filters.q,
    sort: filters.sort,
  } satisfies Record<keyof FilterParams, string | number | boolean | undefined>;
  const sent = Object.entries(values).flatMap(([name, value]): [string, string][] =>
    value === undefined ? [] : [[name, String(value)]],
  );
  return { ...Object.fromEntries(sent), ...pageQueryOf(page) };
};
