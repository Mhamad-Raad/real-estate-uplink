import {
  type ActivityEntry,
  type Currency,
  currencySchema,
  listingStatusSchema,
} from '@uplink/contracts';
import { formatMoney, type Locale } from '@uplink/i18n';
import type { TFunction } from 'i18next';

type Change = ActivityEntry['changes'][number];
type Value = Change['before'];

/**
 * Price changes are logged as "<amount> <currency>" in the smallest unit. Older entries hold only
 * the amount, in the house's currency.
 */
const MONEY = /^(\d{1,16}) ([A-Z]{3})$/;

const moneyText = (value: Value, locale: Locale, currency: Currency) => {
  if (typeof value === 'number') return formatMoney({ amount: value, currency }, locale);
  if (typeof value !== 'string') return undefined;
  const [, amount, code] = MONEY.exec(value) ?? [];
  const logged = currencySchema.safeParse(code);
  if (amount === undefined || !logged.success) return undefined;
  return formatMoney({ amount: Number(amount), currency: logged.data }, locale);
};

type Context = { readonly t: TFunction; readonly locale: Locale; readonly currency: Currency };

const valueText = (field: string, value: Value, { t, locale, currency }: Context): string => {
  if (field === 'status') {
    const status = listingStatusSchema.safeParse(value);
    if (status.success) return t(`dashboardHouses.status.${status.data}`);
  }
  if (value === null) return t('dashboardHouses.history.noValue');
  return moneyText(value, locale, currency) ?? String(value);
};

/** One logged change in words, or undefined when it has nothing to show beside its title. */
export const changeText = (change: Change, context: Context): string | undefined => {
  const { t } = context;
  switch (change.field) {
    case 'terms':
      return t('dashboardHouses.history.termsChanged');
    case 'photos':
      return t('dashboardHouses.history.photosChanged');
    case 'official':
    case 'ours':
    case 'status':
      return `${t(`dashboardHouses.history.fields.${change.field}`)}: ${t(
        'dashboardHouses.history.change',
        {
          before: valueText(change.field, change.before, context),
          after: valueText(change.field, change.after, context),
        },
      )}`;
    default:
      return undefined;
  }
};
