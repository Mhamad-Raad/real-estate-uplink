import { z } from 'zod';
import { LISTING_TEXT_LIMITS } from './listing/listing-staff.ts';
import { leadChannelSchema, leadStatusSchema, preferredTimeSchema } from './shared/enums.ts';
import { idSchema, instantSchema, listingCodeSchema, versionSchema } from './shared/ids.ts';
import { phoneSchema } from './shared/phone.ts';
import { i18nLineSchema, lineSchema, localeSchema, paragraphSchema } from './shared/text.ts';

export const LEAD_LIMITS = { name: 100, notes: 2000 } as const;

/**
 * A customer reaching out about a house. A tap on Call or WhatsApp is recorded without contact
 * details (the conversation happens on the phone); a call-back request leaves a name and number.
 */
export const createLeadRequestSchema = z.discriminatedUnion('channel', [
  z.strictObject({
    channel: z.literal('call'),
    listingCode: listingCodeSchema,
    locale: localeSchema,
  }),
  z.strictObject({
    channel: z.literal('whatsapp'),
    listingCode: listingCodeSchema,
    locale: localeSchema,
  }),
  z.strictObject({
    channel: z.literal('callback'),
    listingCode: listingCodeSchema,
    locale: localeSchema,
    name: lineSchema(LEAD_LIMITS.name),
    phone: phoneSchema,
    preferredTime: preferredTimeSchema,
  }),
]);

export const createLeadResponseSchema = z.strictObject({ received: z.literal(true) });

/** A lead with the customer's details. Staff only. */
export const staffLeadSchema = z.strictObject({
  id: idSchema,
  listing: z.strictObject({
    id: idSchema,
    code: listingCodeSchema,
    title: i18nLineSchema(LISTING_TEXT_LIMITS.title),
  }),
  channel: leadChannelSchema,
  name: lineSchema(LEAD_LIMITS.name).optional(),
  phone: phoneSchema.optional(),
  preferredTime: preferredTimeSchema.optional(),
  locale: localeSchema,
  status: leadStatusSchema,
  assignedTo: idSchema.nullable(),
  notes: paragraphSchema(LEAD_LIMITS.notes).optional(),
  version: versionSchema,
  createdAt: instantSchema,
  updatedAt: instantSchema,
  isSample: z.boolean(),
});

export const updateLeadRequestSchema = z.strictObject({
  version: versionSchema,
  status: leadStatusSchema,
  assignedTo: idSchema.nullable(),
  /** The whole note, or null to clear it; required so a status change never drops it by accident. */
  notes: paragraphSchema(LEAD_LIMITS.notes).nullable(),
});

export type CreateLeadRequest = z.infer<typeof createLeadRequestSchema>;
export type CreateLeadResponse = z.infer<typeof createLeadResponseSchema>;
export type StaffLead = z.infer<typeof staffLeadSchema>;
export type UpdateLeadRequest = z.infer<typeof updateLeadRequestSchema>;
