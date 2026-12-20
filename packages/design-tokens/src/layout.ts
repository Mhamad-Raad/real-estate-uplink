export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  14: 56,
  18: 72,
} as const;

export const screenPadding = space[5];

export const radius = {
  square: 0,
  chip: 14,
  input: 16,
  card: 28,
  sheet: 32,
  pill: 999,
} as const;

export const minTouchTarget = 44;

/** Soft glow behind featured cards, the only elevation on the app background. */
export const featuredGlow = { color: 'rgba(91, 33, 182, 0.25)', blur: 40 } as const;
