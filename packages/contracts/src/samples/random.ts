/** A small, fast generator that gives the same numbers for the same seed (mulberry32). */
export const seededRandom = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
};

export type Random = () => number;

/** A seed from a word (FNV-1a), so each named thing gets its own fixed numbers. */
export const seedFrom = (text: string) => {
  let hash = 2_166_136_261;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16_777_619);
  }
  return hash >>> 0;
};

/** A whole number from `min` to `max`, both included. */
export const intBetween = (random: Random, min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1));

export const pick = <Item>(random: Random, items: readonly Item[]): Item => {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error('Nothing to pick from.');
  return item;
};

const hex = (random: Random, length: number) =>
  Array.from({ length }, () => Math.floor(random() * 16).toString(16)).join('');

/** A version 4 UUID that is always the same for the same name. */
export const sampleId = (name: string) => {
  const random = seededRandom(seedFrom(name));
  const variant = (8 + Math.floor(random() * 4)).toString(16);
  return `${hex(random, 8)}-${hex(random, 4)}-4${hex(random, 3)}-${variant}${hex(random, 3)}-${hex(random, 12)}`;
};

const DAY_MS = 86_400_000;

/** A moment some days (and hours) before `now`, as an ISO string. */
export const daysBefore = (now: Date, days: number, hours = 0) =>
  new Date(now.getTime() - days * DAY_MS - hours * 3_600_000).toISOString();

export const daysAfter = (now: Date, days: number) =>
  new Date(now.getTime() + days * DAY_MS).toISOString();
