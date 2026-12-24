import { ListingRuleError } from './listing-errors.ts';

export type AreaKind = 'governorate' | 'city' | 'neighborhood';

/** The area a house is saved into, as the place rules need it. */
export type PlaceArea = {
  readonly id: string;
  readonly kind: AreaKind;
  readonly archivedAt: Date | null;
};

/**
 * A house sits in a city or one of its neighbourhoods, never a governorate (a neighbourhood
 * always sits in a city, which the areas module holds). A new house, or one moved to another
 * area, needs an active area; a house may keep an area that was archived after it was put there
 * (#74). An area that does not exist is a broken rule of the write, not a missing page.
 */
export const ensurePlace = (
  area: PlaceArea | null,
  current: { readonly areaId: string } | null,
): PlaceArea => {
  if (area === null) throw new ListingRuleError('area_missing');
  if (area.kind === 'governorate') throw new ListingRuleError('area_not_in_city');
  if (area.archivedAt !== null && area.id !== current?.areaId) {
    throw new ListingRuleError('area_archived');
  }
  return area;
};
