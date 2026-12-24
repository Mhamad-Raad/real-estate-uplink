import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { ListingPrice } from './listing-price.ts';
import type { Currency } from './vocabulary.ts';

/** The money fields of a price that the history keeps. */
export const PRICE_FIELDS = [
  'official',
  'ours',
  'downPayment',
  'monthlyPayment',
  'deposit',
] as const;
export type PriceField = (typeof PRICE_FIELDS)[number];

/**
 * One changed amount. Both values are in `currency`; null means the field had no amount in that
 * currency (a down payment before installments, say).
 */
export type PriceChange = {
  readonly field: PriceField;
  readonly oldValue: number | null;
  readonly newValue: number | null;
  readonly currency: Currency;
};

const amountOf = (price: ListingPrice, field: PriceField): number | null => {
  const { terms } = price;
  switch (field) {
    case 'official':
      return price.official;
    case 'ours':
      return price.ours;
    case 'downPayment':
      return terms.kind === 'installments' ? terms.downPayment : null;
    case 'monthlyPayment':
      return terms.kind === 'installments' ? terms.monthlyPayment : null;
    case 'deposit':
      return terms.kind === 'rent' ? (terms.deposit ?? null) : null;
    default:
      return assertNever(field);
  }
};

const amountsOf = (price: ListingPrice | null, currency: Currency) =>
  PRICE_FIELDS.map((field) => ({
    field,
    value: price?.currency === currency ? amountOf(price, field) : null,
  }));

/** The changes from `before` to `after` in one currency, field by field. */
const changesIn = (
  before: ListingPrice | null,
  after: ListingPrice | null,
  currency: Currency,
): PriceChange[] => {
  const old = amountsOf(before, currency);
  return amountsOf(after, currency).flatMap(({ field, value }, index) => {
    const oldValue = old[index]?.value ?? null;
    return oldValue === value ? [] : [{ field, oldValue, newValue: value, currency }];
  });
};

/**
 * Every amount that changed, for the price history (PLAN §6). A new house has no `before`. When
 * the currency changes, the old amounts end in the old currency and the new ones start in the
 * new one, so a row never mixes two currencies.
 */
export const priceChanges = (before: ListingPrice | null, after: ListingPrice): PriceChange[] => {
  if (before === null || before.currency === after.currency) {
    return changesIn(before, after, after.currency);
  }
  return [...changesIn(before, null, before.currency), ...changesIn(null, after, after.currency)];
};
