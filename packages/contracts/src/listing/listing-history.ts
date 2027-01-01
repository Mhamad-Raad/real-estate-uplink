import { z } from 'zod';
import { listingStatusSchema } from '../shared/enums.ts';
import { idSchema, instantSchema } from '../shared/ids.ts';
import { moneySchema } from '../shared/money.ts';
import { pageSchema } from '../shared/pagination.ts';
import { lineSchema } from '../shared/text.ts';
import { activityActionSchema } from '../staff.ts';

/** What happened to a house, told from what changed. */
export const listingHistoryActionSchema = activityActionSchema.extract([
  'create',
  'update',
  'change_price',
  'change_status',
  'assign',
]);

/** Parts of a house the history names without their values. */
export const listingHistoryPartSchema = z.enum([
  'terms',
  'propertyType',
  'facts',
  'features',
  'deedType',
  'area',
  'location',
  'address',
  'title',
  'description',
  'owner',
  'internalNotes',
  'featured',
  'photographer',
  'photos',
  'agreement',
]);

/** One changed part of a house. Only the status and the two prices carry values. */
export const listingHistoryChangeSchema = z.discriminatedUnion('field', [
  z.strictObject({
    field: z.literal('status'),
    before: listingStatusSchema,
    after: listingStatusSchema,
  }),
  z.strictObject({
    field: z.enum(['official', 'ours']),
    before: moneySchema,
    after: moneySchema,
  }),
  z.strictObject({ field: listingHistoryPartSchema }),
]);

/**
 * One saved change of a house. The owner and the internal notes are named, never shown, and only
 * to those who see them on the house; for anyone else a change of nothing more is not listed.
 * Only a new house has no parts.
 */
export const listingHistoryEntrySchema = z.strictObject({
  id: z.int().min(1),
  /** Null for a change the system made, not a person. */
  actor: z.strictObject({ id: idSchema, name: lineSchema(100) }).nullable(),
  action: listingHistoryActionSchema,
  changes: z.array(listingHistoryChangeSchema).max(50),
  at: instantSchema,
});

/** A house's history, newest change first. */
export const listingHistoryPageSchema = pageSchema(listingHistoryEntrySchema);

export type ListingHistoryAction = z.infer<typeof listingHistoryActionSchema>;
export type ListingHistoryPart = z.infer<typeof listingHistoryPartSchema>;
export type ListingHistoryChange = z.infer<typeof listingHistoryChangeSchema>;
export type ListingHistoryEntry = z.infer<typeof listingHistoryEntrySchema>;

const PRICE_FIELDS: ReadonlySet<ListingHistoryChange['field']> = new Set([
  'official',
  'ours',
  'terms',
]);

/** The word for a saved change, from the parts the reader may see: no more may show in it. */
export const listingHistoryActionOf = (
  changes: readonly ListingHistoryChange[],
): ListingHistoryAction => {
  if (changes.some(({ field }) => field === 'status')) return 'change_status';
  if (changes.some(({ field }) => field === 'photographer')) return 'assign';
  const isPrice = changes.length > 0 && changes.every(({ field }) => PRICE_FIELDS.has(field));
  return isPrice ? 'change_price' : 'update';
};
