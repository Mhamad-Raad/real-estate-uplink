import type {
  Currency,
  ListingWrite,
  PriceTerms,
  RentPeriod,
  StaffListing,
  StaffPrice,
} from '@uplink/contracts';
import type { FormSlice } from '../form/use-listing-form';
import { amountText, countText, EMPTY_NUMBER, parseAmount, parseCount } from '../form/parse-input';

export type PricesValues = {
  price: {
    currency: Currency;
    official: string;
    ours: string;
    terms: {
      kind: PriceTerms['kind'];
      downPayment: string;
      monthlyPayment: string;
      months: string;
      period: RentPeriod;
      deposit: string;
    };
  };
};

const termsOf = (values: PricesValues['price']): PriceTerms => {
  const { currency, terms } = values;
  switch (terms.kind) {
    case 'cash':
      return { kind: 'cash' };
    case 'installments':
      return {
        kind: 'installments',
        downPayment: parseAmount(terms.downPayment, currency) ?? EMPTY_NUMBER,
        monthlyPayment: parseAmount(terms.monthlyPayment, currency) ?? EMPTY_NUMBER,
        months: parseCount(terms.months) ?? EMPTY_NUMBER,
      };
    case 'rent': {
      const deposit = parseAmount(terms.deposit, currency);
      return { kind: 'rent', period: terms.period, ...(deposit !== undefined && { deposit }) };
    }
  }
};

/** The price as staff typed it; empty amounts come back as `EMPTY_NUMBER`, others as NaN. */
export const priceOf = (values: PricesValues['price']): StaffPrice => ({
  currency: values.currency,
  official: parseAmount(values.official, values.currency) ?? EMPTY_NUMBER,
  ours: parseAmount(values.ours, values.currency) ?? EMPTY_NUMBER,
  terms: termsOf(values),
});

const termsValues = ({ currency, terms }: StaffPrice): PricesValues['price']['terms'] => {
  const empty = {
    downPayment: '',
    monthlyPayment: '',
    months: '',
    period: 'monthly',
    deposit: '',
  } as const;
  switch (terms.kind) {
    case 'cash':
      return { ...empty, kind: 'cash' };
    case 'installments':
      return {
        ...empty,
        kind: 'installments',
        downPayment: amountText(terms.downPayment, currency),
        monthlyPayment: amountText(terms.monthlyPayment, currency),
        months: countText(terms.months),
      };
    case 'rent':
      return {
        ...empty,
        kind: 'rent',
        period: terms.period,
        deposit: amountText(terms.deposit, currency),
      };
  }
};

/** Official price, our price, currency and how it is paid: cash, installments or rent. */
export const pricesSlice: FormSlice<PricesValues> = {
  fields: ['price'],
  toValues: ({ price }: StaffListing) => ({
    price: {
      currency: price.currency,
      official: amountText(price.official, price.currency),
      ours: amountText(price.ours, price.currency),
      terms: termsValues(price),
    },
  }),
  toWrite: (values, base): ListingWrite => ({ ...base, price: priceOf(values.price) }),
};
