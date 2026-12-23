'use client';

import { useStaffAreas } from '@uplink/api-client';
import { pickText } from '@uplink/contracts';
import { useMemo } from 'react';
import { useLocale } from './use-locale';

/** The cities, named in the page's language, for pickers. */
export const useCities = () => {
  const areas = useStaffAreas();
  const locale = useLocale();
  return useMemo(
    () =>
      (areas.data ?? [])
        .filter(({ kind }) => kind === 'city')
        .map((city) => ({ id: city.id, name: pickText(city.name, locale) })),
    [areas.data, locale],
  );
};
