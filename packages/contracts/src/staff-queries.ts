import { z } from 'zod';
import { SEARCH_TEXT_LENGTH } from './listing/filters.ts';
import {
  leadChannelSchema,
  leadStatusSchema,
  listingStatusSchema,
  submissionStatusSchema,
} from './shared/enums.ts';
import { idSchema } from './shared/ids.ts';
import { lineSchema } from './shared/text.ts';

/** The Houses table: by status and city, and text that matches the title or the code. */
export const staffListingQuerySchema = z.strictObject({
  status: listingStatusSchema.optional(),
  cityId: idSchema.optional(),
  q: lineSchema(SEARCH_TEXT_LENGTH).optional(),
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

export type StaffListingQuery = z.infer<typeof staffListingQuerySchema>;
export type StaffSubmissionQuery = z.infer<typeof staffSubmissionQuerySchema>;
export type StaffLeadQuery = z.infer<typeof staffLeadQuerySchema>;
