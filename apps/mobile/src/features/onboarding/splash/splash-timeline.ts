import { duration } from '@uplink/design-tokens';

/** DESIGN §3.1: the squares pop in 60 ms apart, the centre turns violet, then the grid opens up. */
export const SQUARE_COUNT = 9;
export const CENTRE = 4;
export const STAGGER = 60;
export const POP = duration.fast;
const LAST_POP_END = STAGGER * (SQUARE_COUNT - 1) + POP;
export const GLOW_START = LAST_POP_END;
export const GLOW_END = GLOW_START + duration.fast;
export const OPEN_START = GLOW_END;
/** The grid opens and fades in the time left of the 1.2 s DESIGN allows. */
const OPEN = 360;
export const TOTAL = OPEN_START + OPEN;

/** Where a square sits from the centre: -1, 0 or 1 across and down. Squares never mirror. */
export const offsetOf = (index: number) => ({
  across: (index % 3) - 1,
  down: Math.floor(index / 3) - 1,
});
