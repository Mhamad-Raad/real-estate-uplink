import type { Range } from '@/ui';
import type { SearchFilters } from './filters';

export type Scale = { readonly min: number; readonly max: number; readonly step: number };
type Bounds = { readonly min?: number | undefined; readonly max?: number | undefined };

const USD = 100;

/** Prices are US cents (contracts). Rent is far below sale prices, so it has its own track. */
const SALE: Scale = { min: 0, max: 1_000_000 * USD, step: 10_000 * USD };
const RENT_MONTHLY: Scale = { min: 0, max: 5_000 * USD, step: 100 * USD };
const RENT_YEARLY: Scale = { min: 0, max: 50_000 * USD, step: 1_000 * USD };
export const SIZE_SCALE: Scale = { min: 0, max: 1_000, step: 25 };

export const DOWN_PAYMENT_STEPS = [10_000, 25_000, 50_000, 100_000].map((usd) => usd * USD);
export const MONTHLY_STEPS = [300, 500, 1_000, 2_000].map((usd) => usd * USD);
export const ROOM_STEPS = [1, 2, 3, 4, 5] as const;

/**
 * The price track, or undefined while it would mix scales: the API compares the raw amount, so a
 * price only makes sense once buying is picked, or renting with its period.
 */
export const priceScale = ({ deal, rentPeriod }: SearchFilters): Scale | undefined => {
  switch (deal) {
    case undefined:
      return undefined;
    case 'sale':
      return SALE;
    case 'rent':
      if (rentPeriod === undefined) return undefined;
      return rentPeriod === 'yearly' ? RENT_YEARLY : RENT_MONTHLY;
  }
};

/** The ends of the track mean "no limit", so a full track is no filter at all. */
export const toBounds = ([low, high]: Range, { min, max }: Scale): Bounds | undefined => {
  const bounds = { ...(low > min && { min: low }), ...(high < max && { max: high }) };
  return Object.keys(bounds).length === 0 ? undefined : bounds;
};

export const toRange = (bounds: Bounds | undefined, { min, max }: Scale): Range => [
  Math.min(Math.max(bounds?.min ?? min, min), max),
  Math.max(Math.min(bounds?.max ?? max, max), min),
];
