import { formatMoney, type Locale, type Money } from '@uplink/i18n';
import type { useTranslation } from 'react-i18next';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Every amount comes ready from the API. The app only shows them. */
export type Price = {
  readonly ours: Money;
  /** Both are set only when our price is lower. */
  readonly discount?: { readonly official: Money; readonly savings: Money } | undefined;
  readonly terms:
    | { readonly kind: 'sale' }
    | {
        readonly kind: 'installments';
        readonly down: Money;
        readonly monthly: Money;
        readonly months: number;
      }
    | { readonly kind: 'rent'; readonly period: 'month' | 'year' };
};

/** Stops a line from breaking between a number and its word. */
const keepTogether = (text: string) => text.replaceAll(' ', '\u00a0');

const withPeriod = (amount: string, { terms }: Price, t: Translate) => {
  if (terms.kind !== 'rent') return amount;
  return t(terms.period === 'month' ? 'price.perMonth' : 'price.perYear', { amount });
};

/** The words of a price, shared by what is shown and what screen readers say. */
export const describePrice = (price: Price, locale: Locale, t: Translate) => {
  const { terms, discount } = price;
  return {
    ours: withPeriod(formatMoney(price.ours, locale), price, t),
    official: discount && formatMoney(discount.official, locale),
    installments:
      terms.kind === 'installments'
        ? t('price.installments', {
            down: formatMoney(terms.down, locale),
            monthly: formatMoney(terms.monthly, locale),
            duration: keepTogether(t('units.months', { count: terms.months })),
          })
        : undefined,
  };
};
