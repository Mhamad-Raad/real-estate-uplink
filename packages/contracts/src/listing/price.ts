import { z } from 'zod';
import { type Deal, type Payment, currencySchema, rentPeriodSchema } from '../shared/enums.ts';
import { amountSchema, moneySchema, positiveAmountSchema } from '../shared/money.ts';

/** Installment plans run for at most 30 years. */
export const MAX_INSTALLMENT_MONTHS = 360;

const termsSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('cash') }),
  z.strictObject({
    kind: z.literal('installments'),
    downPayment: positiveAmountSchema,
    monthlyPayment: positiveAmountSchema,
    months: z.int().min(1).max(MAX_INSTALLMENT_MONTHS),
  }),
  z.strictObject({
    kind: z.literal('rent'),
    period: rentPeriodSchema,
    deposit: amountSchema.optional(),
  }),
]);

type PriceShape = {
  readonly official: number;
  readonly ours: number;
  readonly terms: z.infer<typeof termsSchema>;
};

/** Price rule codes, which screens put in words; the message is English, for logs. */
export const priceProblemCodes = [
  'ours_above_official',
  'down_payment_not_below_ours',
  'installments_below_ours',
] as const;
export type PriceProblemCode = (typeof priceProblemCodes)[number];

/**
 * Every code the API sends in `details.problems` with `LISTING_PRICE_INVALID`: the form's rules,
 * amounts or months out of range, and a sold or rented house changing its deal.
 */
export const listingPriceProblemCodes = [
  ...priceProblemCodes,
  'amount_invalid',
  'months_invalid',
  'deal_locked',
  'listing_archived',
] as const;
export type ListingPriceProblemCode = (typeof listingPriceProblemCodes)[number];

export type PriceProblem = {
  readonly code: PriceProblemCode;
  readonly path: readonly string[];
  readonly message: string;
};

/**
 * The price rules (PLAN §6): our price is never above the official one, and an installment plan
 * pays at least our price, with a down payment below it. Empty when the price is valid.
 */
export const priceProblems = ({ official, ours, terms }: PriceShape): PriceProblem[] => {
  const problems: PriceProblem[] = [];
  if (ours > official) {
    problems.push({
      code: 'ours_above_official',
      path: ['ours'],
      message: 'Our price cannot be above the official price.',
    });
  }
  if (terms.kind === 'installments') {
    const { downPayment, monthlyPayment, months } = terms;
    if (downPayment >= ours) {
      problems.push({
        code: 'down_payment_not_below_ours',
        path: ['terms', 'downPayment'],
        message: 'The down payment must be below our price.',
      });
    }
    if (downPayment + monthlyPayment * months < ours) {
      problems.push({
        code: 'installments_below_ours',
        path: ['terms', 'monthlyPayment'],
        message: 'The down payment and all monthly payments must add up to at least our price.',
      });
    }
  }
  return problems;
};

/** A listing's price as staff set it. All amounts are in `currency`'s smallest unit. */
export const staffPriceSchema = z
  .strictObject({
    currency: currencySchema,
    official: positiveAmountSchema,
    ours: positiveAmountSchema,
    terms: termsSchema,
  })
  .superRefine((price, context) => {
    for (const { code, path, message } of priceProblems(price)) {
      context.addIssue({
        code: 'custom',
        path: [...path],
        message,
        params: { problem: code },
        input: price,
      });
    }
  });

export type StaffPrice = z.infer<typeof staffPriceSchema>;
export type PriceTerms = StaffPrice['terms'];

export const dealOf = (terms: PriceTerms): Deal => (terms.kind === 'rent' ? 'rent' : 'sale');
/** Rent has no payment plan; only sales are paid in cash or in installments. */
export const paymentOf = (terms: PriceTerms): Payment | undefined => {
  switch (terms.kind) {
    case 'cash':
      return 'cash';
    case 'installments':
      return 'installments';
    case 'rent':
      return undefined;
  }
};

/** A price as customers see it, ready to show: the apps never work out amounts themselves. */
export const publicPriceSchema = z.strictObject({
  ours: moneySchema,
  /** Set only when our price is lower than the official one. */
  discount: z.strictObject({ official: moneySchema, savings: moneySchema }).optional(),
  terms: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('cash') }),
    z.strictObject({
      kind: z.literal('installments'),
      down: moneySchema,
      monthly: moneySchema,
      months: z.int().min(1).max(MAX_INSTALLMENT_MONTHS),
    }),
    z.strictObject({
      kind: z.literal('rent'),
      period: rentPeriodSchema,
      deposit: moneySchema.optional(),
    }),
  ]),
});

export type PublicPrice = z.infer<typeof publicPriceSchema>;

const publicTerms = ({ currency, terms }: StaffPrice): PublicPrice['terms'] => {
  const money = (amount: number) => ({ amount, currency });
  switch (terms.kind) {
    case 'cash':
      return { kind: 'cash' };
    case 'installments':
      return {
        kind: 'installments',
        down: money(terms.downPayment),
        monthly: money(terms.monthlyPayment),
        months: terms.months,
      };
    case 'rent':
      return {
        kind: 'rent',
        period: terms.period,
        ...(terms.deposit !== undefined && { deposit: money(terms.deposit) }),
      };
  }
};

export const presentPrice = (price: StaffPrice): PublicPrice => {
  const { currency, official, ours } = price;
  return {
    ours: { amount: ours, currency },
    ...(ours < official && {
      discount: {
        official: { amount: official, currency },
        savings: { amount: official - ours, currency },
      },
    }),
    terms: publicTerms(price),
  };
};
