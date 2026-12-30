import { z } from 'zod';

const DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d{1,3})?$/i;

/**
 * A number written in decimal, `1e-7` included, or NaN. `Number` alone also reads hex, spaces and
 * an empty text (as 0), which nobody means in a URL.
 */
export const decimalOf = (text: string) => (DECIMAL.test(text) ? Number(text) : Number.NaN);

/** A decimal number in a URL's query. */
export const decimalParam = z.string().max(32).regex(DECIMAL).transform(Number);
