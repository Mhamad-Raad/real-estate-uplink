import { isolateLtr } from './bidi.ts';
import { toLatinDigits } from './digits.ts';

const IRAQI_MOBILE = /^(?:\+?964|00964)?0?(7\d{9})$/;
const INTERNATIONAL = /^\+[1-9]\d{7,14}$/;
const INVISIBLE_MARKS = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const SEPARATORS = /[\s\-\u2010-\u2015./()]/g;

/**
 * Returns the number as +9647XXXXXXXXX, or null when it is not a phone number.
 * Accepts 07…, 7…, 964…, +964… and 00964…. Other countries need + or 00.
 */
export const normalizePhone = (input: string): string | null => {
  const compact = toLatinDigits(input).replace(INVISIBLE_MARKS, '').replace(SEPARATORS, '');
  const iraqi = IRAQI_MOBILE.exec(compact)?.[1];
  if (iraqi) return `+964${iraqi}`;

  const international = compact.replace(/^00/, '+');
  const isForeign = INTERNATIONAL.test(international) && !international.startsWith('+964');
  return isForeign ? international : null;
};

/** Shows +9647501234567 as +964 750 123 4567, in left-to-right order. */
export const formatPhone = (e164: string) =>
  isolateLtr(e164.replace(/^\+964(\d{3})(\d{3})(\d{4})$/, '+964 $1 $2 $3'));
