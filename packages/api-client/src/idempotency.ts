const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const LENGTH = 32;

/**
 * A key for one form send. It only has to be unique, not secret, so `Math.random` is enough and
 * works on every phone without a native module.
 */
export const createIdempotencyKey = (random: () => number = Math.random) =>
  Array.from(
    { length: LENGTH },
    () => ALPHABET[Math.floor(random() * ALPHABET.length)] ?? 'A',
  ).join('');
