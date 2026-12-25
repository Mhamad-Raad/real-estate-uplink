const HERO_RATIO = 0.95;
const MAX_HERO = 560;

/** The hero photo's height for a screen width, shared by the page and its skeleton. */
export const heroHeight = (width: number) => Math.min(Math.round(width * HERO_RATIO), MAX_HERO);
