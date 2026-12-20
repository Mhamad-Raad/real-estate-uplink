export type Range = readonly [low: number, high: number];
export type Scale = { readonly min: number; readonly max: number; readonly step: number };
export type RangeEnd = 0 | 1;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** Where a value sits on the track, from 0 to 1. */
export const toFraction = (value: number, { min, max }: Scale) =>
  max === min ? 0 : clamp((value - min) / (max - min), 0, 1);

/** The nearest step on the track. The end of the track always counts as a step. */
export const toValue = (fraction: number, { min, max, step }: Scale) => {
  const raw = min + clamp(fraction, 0, 1) * (max - min);
  const stepped = min + Math.round((raw - min) / step) * step;
  return raw >= max - step / 4 ? max : clamp(stepped, min, max);
};

/** Moves one end. The two ends can meet but never cross. */
export const moveEnd = (range: Range, end: RangeEnd, value: number, scale: Scale): Range => {
  const [low, high] = range;
  return end === 0 ? [clamp(value, scale.min, high), high] : [low, clamp(value, low, scale.max)];
};
