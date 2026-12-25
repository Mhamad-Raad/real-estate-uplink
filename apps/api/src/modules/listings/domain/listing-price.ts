import { assertNever } from '../../../shared/kernel/assert-never.ts';
import { ListingPriceError, type PriceProblem } from './listing-errors.ts';
import { isAmount, isPositiveAmount } from './money.ts';
import type { Currency, Deal, RentPeriod } from './vocabulary.ts';

/** Installment plans run for at most 30 years. */
export const MAX_INSTALLMENT_MONTHS = 360;

export type PriceTerms =
  | { readonly kind: 'cash' }
  | {
      readonly kind: 'installments';
      readonly downPayment: number;
      readonly monthlyPayment: number;
      readonly months: number;
    }
  | { readonly kind: 'rent'; readonly period: RentPeriod; readonly deposit?: number | undefined };

/**
 * A house's price as staff set it: the official price, our lower "price through us", and how it
 * is paid. Every amount is in `currency`'s smallest unit.
 */
export type ListingPrice = {
  readonly currency: Currency;
  readonly official: number;
  readonly ours: number;
  readonly terms: PriceTerms;
};

export const dealOf = (terms: PriceTerms): Deal => (terms.kind === 'rent' ? 'rent' : 'sale');

const isMonths = (months: number) =>
  Number.isSafeInteger(months) && months >= 1 && months <= MAX_INSTALLMENT_MONTHS;

const termAmountsAreValid = (terms: PriceTerms): boolean => {
  switch (terms.kind) {
    case 'cash':
      return true;
    case 'installments':
      return isPositiveAmount(terms.downPayment) && isPositiveAmount(terms.monthlyPayment);
    case 'rent':
      return terms.deposit === undefined || isAmount(terms.deposit);
    default:
      return assertNever(terms);
  }
};

/** Amounts that are not whole smallest units in range, and months out of range. */
const shapeProblems = ({ official, ours, terms }: ListingPrice): PriceProblem[] => {
  const amountsAreValid = isPositiveAmount(official) && isPositiveAmount(ours);
  const monthsAreValid = terms.kind !== 'installments' || isMonths(terms.months);
  return [
    ...(amountsAreValid && termAmountsAreValid(terms) ? [] : (['amount_invalid'] as const)),
    ...(monthsAreValid ? [] : (['months_invalid'] as const)),
  ];
};

/**
 * The price rules (PLAN §6): both prices above zero, ours never above the official one, and an
 * installment plan pays at least our price, with a down payment below it. Empty when valid.
 */
export const priceProblems = (price: ListingPrice): PriceProblem[] => {
  const shape = shapeProblems(price);
  if (shape.length > 0) return shape;
  const { official, ours, terms } = price;
  const problems: PriceProblem[] = [];
  if (ours > official) problems.push('ours_above_official');
  if (terms.kind === 'installments') {
    if (terms.downPayment >= ours) problems.push('down_payment_not_below_ours');
    if (terms.downPayment + terms.monthlyPayment * terms.months < ours) {
      problems.push('installments_below_ours');
    }
  }
  return problems;
};

export const ensureValidPrice = (price: ListingPrice): ListingPrice => {
  const problems = priceProblems(price);
  if (problems.length > 0) throw new ListingPriceError(problems);
  return price;
};
