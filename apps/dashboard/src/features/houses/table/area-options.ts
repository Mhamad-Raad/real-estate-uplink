import { cityIdOf, pickText, type Locale, type StaffArea } from '@uplink/contracts';
import { ALL_CITIES, cityChoices } from '@/lib/use-cities';

export type AreaOption = { readonly value: string; readonly label: string };

const byLabel = (locale: Locale) => (a: AreaOption, b: AreaOption) =>
  a.label.localeCompare(b.label, locale);

export const cityOptions = (areas: readonly StaffArea[], locale: Locale): AreaOption[] =>
  cityChoices(areas, locale, ALL_CITIES)
    .map(({ id, name }) => ({ value: id, label: name }))
    .sort(byLabel(locale));

/** The neighbourhoods of one city; none until a city is picked, so the list stays short. */
export const neighbourhoodOptions = (
  areas: readonly StaffArea[],
  cityId: string | undefined,
  locale: Locale,
): AreaOption[] => {
  if (cityId === undefined) return [];
  const byId = new Map(areas.map((area) => [area.id, area]));
  return areas
    .filter(({ kind, id }) => kind === 'neighborhood' && cityIdOf(id, byId) === cityId)
    .map(({ id, name }) => ({ value: id, label: pickText(name, locale) }))
    .sort(byLabel(locale));
};

/** "Neighbourhood, City" for a house, or the city alone when the house sits in the city itself. */
export const placeLabel = (
  areaId: string,
  areas: ReadonlyMap<string, StaffArea>,
  locale: Locale,
  join: (area: string, city: string) => string,
): string => {
  const area = areas.get(areaId);
  if (area === undefined) return '';
  const cityId = cityIdOf(areaId, areas);
  const city = cityId === undefined || cityId === areaId ? undefined : areas.get(cityId);
  const areaName = pickText(area.name, locale);
  return city === undefined ? areaName : join(areaName, pickText(city.name, locale));
};
