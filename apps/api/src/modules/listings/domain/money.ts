import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { Currency } from './vocabulary.ts';

/** Smallest units in one whole: cents for USD, whole dinars for IQD (fils are not used). */
export const UNITS_PER_WHOLE: Readonly<Record<Currency, number>> = { USD: 100, IQD: 1 };

/**
 * The largest amount: 10 trillion dinars, far above any house. Kept low so that cents times
 * months or times 100 stay exact integers.
 */
export const MAX_AMOUNT = 10_000_000_000_000;

/** An amount of money in its currency's smallest unit. Never a float. */
export type Money = { readonly amount: number; readonly currency: Currency };

/** A whole number of smallest units, from zero up to `MAX_AMOUNT`. */
export const isAmount = (value: number) =>
  Number.isSafeInteger(value) && value >= 0 && value <= MAX_AMOUNT;

export const isPositiveAmount = (value: number) => isAmount(value) && value > 0;

/** Dinars for one US dollar, as staff set it in Settings. */
export const isUsdToIqd = (value: number) =>
  Number.isSafeInteger(value) && value >= 100 && value <= 100_000;

/** The amount in US cents, for filters and sorting across currencies. Rounded to whole cents. */
export const toUsdCents = ({ amount, currency }: Money, usdToIqd: number): number => {
  if (!isUsdToIqd(usdToIqd)) throw new RangeError('The exchange rate is out of range');
  switch (currency) {
    case 'USD':
      return amount;
    case 'IQD':
      return Math.round((amount * UNITS_PER_WHOLE.USD) / usdToIqd);
    default:
      return assertNever(currency);
  }
};
