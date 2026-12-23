import { type Currency, UNITS_PER_WHOLE } from '@uplink/contracts';
import { toLatinDigits } from '@uplink/i18n';

/*
 * Form fields hold the text people type. These turn it into the numbers the contracts check.
 * Empty text means "not set"; text that is not a number becomes NaN, which the schema refuses
 * with a type error, so the field shows "Enter a number".
 */

/**
 * Stands for an empty field the schema needs. It is not a finite number, so the schema refuses it,
 * and the words say "needed" instead of "Enter a number".
 */
export const EMPTY_NUMBER = Number.NEGATIVE_INFINITY;

const GROUPING = /[\s,\u066c\u060c]/g;
const ARABIC_DECIMAL = /\u066b/g;
const clean = (text: string) =>
  toLatinDigits(text).trim().replace(GROUPING, '').replace(ARABIC_DECIMAL, '.');

/** A whole number, such as a room count or a year. */
export const parseCount = (text: string): number | undefined => {
  const value = clean(text);
  if (value === '') return undefined;
  return /^-?\d+$/.test(value) ? Number(value) : Number.NaN;
};

/** A position in degrees, such as 35.5613. A comma is a decimal point here, never grouping. */
export const parseDegrees = (text: string): number | undefined => {
  const value = toLatinDigits(text)
    .trim()
    .replace(/[,\u066b]/g, '.');
  if (value === '') return undefined;
  return /^-?\d{1,3}(\.\d{1,8})?$/.test(value) ? Number(value) : Number.NaN;
};

/**
 * An amount typed in whole dollars or dinars, in the smallest unit (cents for USD, PLAN money
 * rules). Worked out on the digits, never with floats.
 */
export const parseAmount = (text: string, currency: Currency): number | undefined => {
  const value = clean(text);
  if (value === '') return undefined;
  const decimals = String(UNITS_PER_WHOLE[currency]).length - 1;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  const [, whole = '', fraction = ''] = match ?? [];
  if (!match || fraction.length > decimals) return Number.NaN;
  return Number(whole) * UNITS_PER_WHOLE[currency] + Number(fraction.padEnd(decimals, '0') || 0);
};

/** The text a field starts with for an amount in the smallest unit. */
export const amountText = (amount: number | undefined, currency: Currency): string => {
  if (amount === undefined) return '';
  const units = UNITS_PER_WHOLE[currency];
  const whole = Math.trunc(amount / units);
  const rest = amount % units;
  if (rest === 0) return String(whole);
  return `${String(whole)}.${String(rest).padStart(String(units).length - 1, '0')}`;
};

export const countText = (value: number | undefined): string =>
  value === undefined ? '' : String(value);

/** Empty text is "not written yet". */
export const optionalText = (text: string): string | undefined =>
  text.trim() === '' ? undefined : text;
