import { ListingRuleError, type ListingRule } from './listing-errors.ts';
import type { FeatureCode, PropertyType } from './vocabulary.ts';

/** The limits of each fact; the contracts use the same ones (`vocabulary.test.ts`). */
export const FACT_LIMITS = {
  rooms: 30,
  /** Built area and land, in whole square metres. */
  areaM2: { min: 10, max: 1_000_000 },
  floors: 60,
  floorNumber: { min: -3, max: 100 },
  yearBuilt: { min: 1900, max: 2100 },
} as const;

export type Facts = {
  readonly bedrooms?: number | undefined;
  readonly bathrooms?: number | undefined;
  /** Built area, in square metres. */
  readonly sizeM2: number;
  /** Land, for houses and farms. */
  readonly landM2?: number | undefined;
  readonly floors?: number | undefined;
  /** The floor an apartment is on; 0 is the ground floor. */
  readonly floorNumber?: number | undefined;
  readonly yearBuilt?: number | undefined;
  readonly furnished: boolean;
};

const isWholeIn = (value: number, min: number, max: number) =>
  Number.isSafeInteger(value) && value >= min && value <= max;

/** A count of bedrooms or bathrooms. */
export const isRoomCount = (value: number) => isWholeIn(value, 0, FACT_LIMITS.rooms);

/** A built area or a piece of land, in whole square metres. */
export const isAreaM2 = (value: number) =>
  isWholeIn(value, FACT_LIMITS.areaM2.min, FACT_LIMITS.areaM2.max);

const optional = (value: number | undefined, check: (value: number) => boolean) =>
  value === undefined || check(value);

const isInRange = (facts: Facts) =>
  optional(facts.bedrooms, isRoomCount) &&
  optional(facts.bathrooms, isRoomCount) &&
  isAreaM2(facts.sizeM2) &&
  optional(facts.landM2, isAreaM2) &&
  optional(facts.floors, (value) => isWholeIn(value, 1, FACT_LIMITS.floors)) &&
  optional(facts.floorNumber, (value) =>
    isWholeIn(value, FACT_LIMITS.floorNumber.min, FACT_LIMITS.floorNumber.max),
  ) &&
  optional(facts.yearBuilt, (value) =>
    isWholeIn(value, FACT_LIMITS.yearBuilt.min, FACT_LIMITS.yearBuilt.max),
  );

/**
 * Facts follow the type (PLAN §9): a floor number only for apartments, land only for houses and
 * farms, and bedrooms and bathrooms for everything but farms. Every number stays in its range.
 */
export const factProblems = (propertyType: PropertyType, facts: Facts): ListingRule[] => {
  const needsRooms = propertyType !== 'farm';
  return [
    ...(isInRange(facts) ? [] : (['fact_out_of_range'] as const)),
    ...(propertyType !== 'apartment' && facts.floorNumber !== undefined
      ? (['floor_number_not_apartment'] as const)
      : []),
    ...(propertyType === 'apartment' && facts.landM2 !== undefined
      ? (['land_on_apartment'] as const)
      : []),
    ...(needsRooms && facts.bedrooms === undefined ? (['bedrooms_missing'] as const) : []),
    ...(needsRooms && facts.bathrooms === undefined ? (['bathrooms_missing'] as const) : []),
  ];
};

/** Throws the first broken fact rule; features are listed once each. */
export const ensureValidFacts = (
  propertyType: PropertyType,
  facts: Facts,
  features: readonly FeatureCode[],
) => {
  const [problem] = factProblems(propertyType, facts);
  if (problem !== undefined) throw new ListingRuleError(problem);
  if (new Set(features).size !== features.length) throw new ListingRuleError('feature_twice');
};
