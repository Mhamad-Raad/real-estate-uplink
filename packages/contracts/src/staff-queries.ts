import { z } from 'zod';
import { SEARCH_TEXT_LENGTH } from './listing/filters.ts';
import {
  dealSchema,
  leadChannelSchema,
  leadStatusSchema,
  listingStatusSchema,
  propertyTypeSchema,
  submissionStatusSchema,
} from './shared/enums.ts';
import { idSchema, listingCodeSchema } from './shared/ids.ts';
import {
  type PageQuery,
  type PageRequest,
  pageQueryOf,
  pageQuerySchema,
} from './shared/pagination.ts';
import { lineSchema } from './shared/text.ts';

/** What the Houses table sorts by. Price is our price in US cents, so currencies compare. */
export const staffListingSortSchema = z.strictObject({
  by: z.enum(['updated', 'price', 'code']),
  order: z.enum(['asc', 'desc']),
});

/**
 * The Houses table: by status, deal, type, city and area, text that matches the title or the
 * code, and one exact code (the editor opens a house by its code). Newest change first by default.
 */
export const staffListingQuerySchema = z.strictObject({
  status: listingStatusSchema.optional(),
  deal: dealSchema.optional(),
  propertyType: propertyTypeSchema.optional(),
  cityId: idSchema.optional(),
  areaId: idSchema.optional(),
  code: listingCodeSchema.optional(),
  q: lineSchema(SEARCH_TEXT_LENGTH).optional(),
  sort: staffListingSortSchema.optional(),
});

export const staffSubmissionQuerySchema = z.strictObject({
  status: submissionStatusSchema.optional(),
  assignedTo: idSchema.optional(),
});

export const staffLeadQuerySchema = z.strictObject({
  status: leadStatusSchema.optional(),
  channel: leadChannelSchema.optional(),
  assignedTo: idSchema.optional(),
  listingId: idSchema.optional(),
});

export type StaffListingSort = z.infer<typeof staffListingSortSchema>;
export type StaffListingQuery = z.infer<typeof staffListingQuerySchema>;
export type StaffSubmissionQuery = z.infer<typeof staffSubmissionQuerySchema>;
export type StaffLeadQuery = z.infer<typeof staffLeadQuerySchema>;

/** The sort of the Houses table as one word in a URL, as in `price_asc`. */
export const staffListingSortParamSchema = z.enum([
  'updated_desc',
  'updated_asc',
  'price_asc',
  'price_desc',
  'code_asc',
  'code_desc',
]);

/**
 * `GET /v1/staff/listings` in a URL: the filters of `staffListingQuerySchema`, the sort as one
 * word, and the page. Every value is text, as query strings are.
 */
export const staffListingSearchParamsSchema = z.strictObject({
  ...staffListingQuerySchema.shape,
  sort: staffListingSortParamSchema.optional(),
  ...pageQuerySchema.shape,
});

export type StaffListingSortParam = z.infer<typeof staffListingSortParamSchema>;
export type StaffListingSearchParams = z.infer<typeof staffListingSearchParamsSchema>;

const sortParamOf = ({ by, order }: StaffListingSort): StaffListingSortParam => `${by}_${order}`;

const sortOfParam = (param: StaffListingSortParam): StaffListingSort => {
  const [by, order] = param.split('_');
  return staffListingSortSchema.parse({ by, order });
};

/** The query values of a Houses table request, to put in a URL. */
export const staffListingSearchParams = (
  query: StaffListingQuery,
  page: PageRequest,
): Record<string, string> => {
  const { sort, ...filters } = query;
  const values = Object.entries(filters).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  );
  return {
    ...Object.fromEntries(values),
    ...(sort !== undefined && { sort: sortParamOf(sort) }),
    ...pageQueryOf(page),
  };
};

/** The query and page of parsed search params, as the API's use cases take them. */
export const staffListingRequestOf = (
  params: StaffListingSearchParams,
): { query: StaffListingQuery; page: PageQuery } => {
  const { sort, cursor, limit, ...filters } = params;
  return {
    query: { ...filters, ...(sort !== undefined && { sort: sortOfParam(sort) }) },
    page: { ...(cursor !== undefined && { cursor }), ...(limit !== undefined && { limit }) },
  };
};
