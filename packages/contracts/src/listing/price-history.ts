import { z } from 'zod';
import { currencySchema, dealSchema, rentPeriodSchema } from '../shared/enums.ts';
import { idSchema, instantSchema } from '../shared/ids.ts';
import { amountSchema } from '../shared/money.ts';
import { pageSchema } from '../shared/pagination.ts';

/** The parts of a price the history keeps: the amounts, and the months of a plan. */
export const priceHistoryFieldSchema = z.enum([
  'official',
  'ours',
  'downPayment',
  'monthlyPayment',
  'months',
  'deposit',
]);

/**
 * One changed part of a house's price. Amounts are in `currency`'s smallest unit; `months` is a
 * count. Each row keeps its basis (currency, deal and rent period), so a row never compares two
 * kinds of amount: a change of basis ends the old values (new value null) and starts the new ones
 * (old value null).
 */
export const priceChangeSchema = z.strictObject({
  id: idSchema,
  field: priceHistoryFieldSchema,
  oldValue: amountSchema.nullable(),
  newValue: amountSchema.nullable(),
  currency: currencySchema,
  deal: dealSchema,
  rentPeriod: rentPeriodSchema.nullable(),
  changedBy: idSchema,
  changedAt: instantSchema,
});

/** A house's price history, newest change first. */
export const priceHistoryPageSchema = pageSchema(priceChangeSchema);

export type PriceHistoryField = z.infer<typeof priceHistoryFieldSchema>;
export type PriceChange = z.infer<typeof priceChangeSchema>;
