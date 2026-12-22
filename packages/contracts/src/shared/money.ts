import { z } from 'zod';
import { type Currency, currencySchema } from './enums.ts';

/** Cents for USD, whole dinars for IQD (fils are not used). */
export const UNITS_PER_WHOLE: Readonly<Record<Currency, number>> = { USD: 100, IQD: 1 };

/**
 * The largest amount: 10 trillion dinars, far above any house. Kept low so that cents times
 * months or times 100 stay exact integers.
 */
export const MAX_AMOUNT = 10_000_000_000_000;

/** An amount in the smallest unit in use. Never a float. */
export const amountSchema = z.int().min(0).max(MAX_AMOUNT);
export const positiveAmountSchema = amountSchema.min(1);

export const moneySchema = z.strictObject({ amount: amountSchema, currency: currencySchema });
export type Money = z.infer<typeof moneySchema>;

/** Dinars for one US dollar, as staff set it in Settings. */
export const usdToIqdSchema = z.int().min(100).max(100_000);

/** The amount in US cents, for filters and sorting across currencies. Rounded to whole cents. */
export const toUsdCents = ({ amount, currency }: Money, usdToIqd: number): number => {
  switch (currency) {
    case 'USD':
      return amount;
    case 'IQD':
      return Math.round((amount * UNITS_PER_WHOLE.USD) / usdToIqd);
  }
};
