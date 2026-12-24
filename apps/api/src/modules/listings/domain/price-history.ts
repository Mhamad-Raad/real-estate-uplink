import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { ListingPrice } from './listing-price.ts';
import type { Currency } from './vocabulary.ts';

/** The fields of a price that the history keeps: the amounts, and the months of a plan. */
export const PRICE_FIELDS = [
  'official',
  'ours',
  'downPayment',
  'monthlyPayment',
  'months',
  'deposit',
] as const;
export type PriceField = (typeof PRICE_FIELDS)[number];

/**
 * One changed field. Amounts are in `currency`; `months` is a count, and its row carries the
 * price's currency only because every row has one. Null means the field had no value under that
 * basis (a down payment before installments, say).
 */
export type PriceChange = {
  readonly field: PriceField;
  readonly oldValue: number | null;
  readonly newValue: number | null;
  readonly currency: Currency;
};

const valueOf = (price: ListingPrice, field: PriceField): number | null => {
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
    case 'months':
      return terms.kind === 'installments' ? terms.months : null;
    case 'deposit':
      return terms.kind === 'rent' ? (terms.deposit ?? null) : null;
    default:
      return assertNever(field);
  }
};

/**
 * What the amounts are counted in: the currency, and for a rent the period it is paid for. A
 * monthly rent of 900 and a yearly one of 900 are different prices, as are a sale and a rent.
 */
const basisOf = ({ currency, terms }: ListingPrice) =>
  `${currency} ${terms.kind === 'rent' ? terms.period : 'sale'}`;

const valuesOf = (price: ListingPrice | null) =>
  PRICE_FIELDS.map((field) => ({ field, value: price === null ? null : valueOf(price, field) }));

/** The changes from `before` to `after` on one basis, field by field. */
const changesIn = (
  before: ListingPrice | null,
  after: ListingPrice | null,
  currency: Currency,
): PriceChange[] => {
  const old = valuesOf(before);
  return valuesOf(after).flatMap(({ field, value }, index) => {
    const oldValue = old[index]?.value ?? null;
    return oldValue === value ? [] : [{ field, oldValue, newValue: value, currency }];
  });
};

/**
 * Every field that changed, for the price history (PLAN §6). A new house has no `before`. When
 * the basis changes (another currency, another rent period, or sale to rent and back), the old
 * values end on the old basis and the new ones start on the new one, so a row never compares
 * two kinds of amount.
 */
export const priceChanges = (before: ListingPrice | null, after: ListingPrice): PriceChange[] => {
  if (before === null || basisOf(before) === basisOf(after)) {
    return changesIn(before, after, after.currency);
  }
  return [...changesIn(before, null, before.currency), ...changesIn(null, after, after.currency)];
};
