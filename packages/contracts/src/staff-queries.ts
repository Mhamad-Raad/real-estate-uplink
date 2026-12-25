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
