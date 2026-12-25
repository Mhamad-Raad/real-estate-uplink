'use client';

import { useStaffAreas } from '@uplink/api-client';
import { type Locale, pickText, type StaffArea } from '@uplink/contracts';
import { useMemo } from 'react';
import { useLocale } from './use-locale';

/** Every city counts, archived or not: for naming what was saved. */
export const ALL_CITIES = 'all';

/** `ALL_CITIES`, or for a picker the city it shows now. */
export type CityKeep = typeof ALL_CITIES | { readonly shown: string | null };

/**
 * The cities, named in the page's language. For a picker, archived cities are left out except
 * the one it shows now, so a saved choice still reads.
 */
export const cityChoices = (areas: readonly StaffArea[], locale: Locale, keep: CityKeep) =>
  areas
    .filter(
      ({ kind, id, archivedAt }) =>
        kind === 'city' && (keep === ALL_CITIES || archivedAt === null || id === keep.shown),
    )
    .map((city) => ({ id: city.id, name: pickText(city.name, locale) }));

export const useCities = (keep: CityKeep) => {
  const areas = useStaffAreas();
  const locale = useLocale();
  const shown = keep === ALL_CITIES ? keep : keep.shown;
  return useMemo(
    () => cityChoices(areas.data ?? [], locale, shown === ALL_CITIES ? shown : { shown }),
    [areas.data, locale, shown],
  );
};
