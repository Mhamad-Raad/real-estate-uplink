import type { Currency, Locale, Money } from '@uplink/contracts';
import { UNITS_PER_WHOLE } from '@uplink/contracts';
import { isolate, isolateLtr } from './bidi.ts';

/*
 * Phones differ in what they know about Kurdish, so words and order come from here. Intl only
 * groups digits and reads the time zone, which behaves the same on every device.
 */
const NUMBER_LOCALE = 'en-u-nu-latn';
const TIME_ZONE = 'Asia/Baghdad';

const DINAR: Record<Locale, string> = { ckb: 'دینار', ar: 'دينار', en: 'IQD' };
const SQUARE_METERS: Record<Locale, string> = { ckb: 'م²', ar: 'م²', en: 'm²' };

const MONTHS: Record<Locale, readonly string[]> = {
  ckb: [
    'کانوونی دووەم',
    'شوبات',
    'ئازار',
    'نیسان',
    'ئایار',
    'حوزەیران',
    'تەممووز',
    'ئاب',
    'ئەیلوول',
    'تشرینی یەکەم',
    'تشرینی دووەم',
    'کانوونی یەکەم',
  ],
  ar: [
    'كانون الثاني',
    'شباط',
    'آذار',
    'نيسان',
    'أيار',
    'حزيران',
    'تموز',
    'آب',
    'أيلول',
    'تشرين الأول',
    'تشرين الثاني',
    'كانون الأول',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

const wholeNumber = new Intl.NumberFormat(NUMBER_LOCALE, { maximumFractionDigits: 0 });
const shortNumber = new Intl.NumberFormat(NUMBER_LOCALE, { maximumFractionDigits: 1 });
const cents = new Intl.NumberFormat(NUMBER_LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const dateParts = new Intl.DateTimeFormat(NUMBER_LOCALE, {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

const withCurrency = (digits: string, currency: Currency, locale: Locale) => {
  switch (currency) {
    case 'USD':
      return isolateLtr(digits.startsWith('-') ? `-$${digits.slice(1)}` : `$${digits}`);
    case 'IQD':
      return isolate(`${digits} ${DINAR[locale]}`);
  }
};

export const formatNumber = (value: number) => shortNumber.format(value);

/** $120,000 or 150,000,000 دینار. Cents appear only when there are some. */
export const formatMoney = ({ amount, currency }: Money, locale: Locale) => {
  const whole = amount / UNITS_PER_WHOLE[currency];
  const format = Number.isInteger(whole) ? wholeNumber : cents;
  return withCurrency(format.format(whole), currency, locale);
};

const shorten = (value: number) => {
  // Each step starts where the one below would round to "1,000": 999,950 would be "1,000k".
  if (Math.abs(value) >= 999_950_000) return `${shortNumber.format(value / 1_000_000_000)}B`;
  if (Math.abs(value) >= 999_950) return `${shortNumber.format(value / 1_000_000)}M`;
  if (Math.abs(value) >= 1_000) return `${shortNumber.format(value / 1_000)}k`;
  return wholeNumber.format(value);
};

/** $120k, for map pins and other tight places. */
export const formatMoneyShort = ({ amount, currency }: Money, locale: Locale) =>
  withCurrency(shorten(amount / UNITS_PER_WHOLE[currency]), currency, locale);

export const formatArea = (squareMeters: number, locale: Locale) =>
  isolate(`${formatNumber(squareMeters)} ${SQUARE_METERS[locale]}`);

/** The calendar day in Iraq, such as 20 December 2026. */
export const formatDate = (date: Date, locale: Locale) => {
  const parts = dateParts.formatToParts(date);
  const read = (type: 'year' | 'month' | 'day') =>
    Number(parts.find((part) => part.type === type)?.value);
  const month = MONTHS[locale][read('month') - 1] ?? '';
  const [day, year] = [read('day'), read('year')];
  return locale === 'ckb' ? `${day}ی ${month}ی ${year}` : `${day} ${month} ${year}`;
};

const timeParts = new Intl.DateTimeFormat(NUMBER_LOCALE, {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The day and the 24-hour time in Iraq, such as 20 December 2026, 14:05. Times stay left to right. */
export const formatDateTime = (date: Date, locale: Locale) =>
  `${formatDate(date, locale)}${locale === 'en' ? ', ' : '، '}${isolate(timeParts.format(date))}`;
