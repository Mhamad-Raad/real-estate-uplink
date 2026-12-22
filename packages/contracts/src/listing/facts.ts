import { z } from 'zod';
import type { PropertyType } from '../shared/enums.ts';

export const FACT_LIMITS = {
  rooms: 30,
  sizeM2: 1_000_000,
  floors: 60,
  floorNumber: { min: -3, max: 100 },
  yearBuilt: { min: 1900, max: 2100 },
} as const;

export const factsSchema = z.strictObject({
  bedrooms: z.int().min(0).max(FACT_LIMITS.rooms).optional(),
  bathrooms: z.int().min(0).max(FACT_LIMITS.rooms).optional(),
  /** Built area. */
  sizeM2: z.int().min(10).max(FACT_LIMITS.sizeM2),
  /** Land, for houses and farms. */
  landM2: z.int().min(10).max(FACT_LIMITS.sizeM2).optional(),
  floors: z.int().min(1).max(FACT_LIMITS.floors).optional(),
  /** The floor an apartment is on; 0 is the ground floor. */
  floorNumber: z.int().min(FACT_LIMITS.floorNumber.min).max(FACT_LIMITS.floorNumber.max).optional(),
  yearBuilt: z.int().min(FACT_LIMITS.yearBuilt.min).max(FACT_LIMITS.yearBuilt.max).optional(),
  furnished: z.boolean(),
});

export type Facts = z.infer<typeof factsSchema>;

export type FactProblem = { readonly path: readonly string[]; readonly message: string };

/**
 * Facts follow the type (PLAN §9): a floor number only for apartments, land only for houses and
 * farms, and bedrooms and bathrooms for everything but farms.
 */
export const factProblems = (propertyType: PropertyType, facts: Facts): FactProblem[] => {
  const problems: FactProblem[] = [];
  const isFarm = propertyType === 'farm';
  if (propertyType !== 'apartment' && facts.floorNumber !== undefined) {
    problems.push({ path: ['floorNumber'], message: 'Only apartments have a floor number.' });
  }
  if (propertyType === 'apartment' && facts.landM2 !== undefined) {
    problems.push({ path: ['landM2'], message: 'Apartments have no land of their own.' });
  }
  if (!isFarm && facts.bedrooms === undefined) {
    problems.push({ path: ['bedrooms'], message: 'Houses and apartments need bedrooms.' });
  }
  if (!isFarm && facts.bathrooms === undefined) {
    problems.push({ path: ['bathrooms'], message: 'Houses and apartments need bathrooms.' });
  }
  return problems;
};
