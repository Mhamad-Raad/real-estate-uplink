import { type ActivityEntry, currencySchema, listingStatusSchema } from '@uplink/contracts';
import { formatMoney, type Locale } from '@uplink/i18n';
import type { TFunction } from 'i18next';

type Change = ActivityEntry['changes'][number];
type Value = Change['before'];

/** Price changes are logged as "<amount> <currency>" in the smallest unit (the sample API). */
const MONEY = /^(\d{1,16}) ([A-Z]{3})$/;

const moneyText = (value: Value, locale: Locale) => {
  if (typeof value !== 'string') return undefined;
  const [, amount, code] = MONEY.exec(value) ?? [];
  const currency = currencySchema.safeParse(code);
  if (amount === undefined || !currency.success) return undefined;
  return formatMoney({ amount: Number(amount), currency: currency.data }, locale);
};

const valueText = (field: string, value: Value, t: TFunction, locale: Locale): string => {
  if (field === 'status') {
    const status = listingStatusSchema.safeParse(value);
    if (status.success) return t(`dashboardHouses.status.${status.data}`);
  }
  return moneyText(value, locale) ?? String(value ?? '—');
};

/** One logged change in words, or undefined when it has nothing to show beside its title. */
export const changeText = (change: Change, t: TFunction, locale: Locale): string | undefined => {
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
          before: valueText(change.field, change.before, t, locale),
          after: valueText(change.field, change.after, t, locale),
        },
      )}`;
    default:
      return undefined;
  }
};
