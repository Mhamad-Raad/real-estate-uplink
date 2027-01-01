import { useAppConfig } from '@uplink/api-client';
import type { City } from '@uplink/contracts';
import { useCityId } from '../first-launch';

export type CurrentCity =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly retry: () => void }
  | { readonly status: 'ready'; readonly city: City };

/**
 * The one city Home, search and the map show and name (PLAN §9): the one chosen on first launch or
 * with the city switch. A stored city the API no longer lists falls back to its first one.
 */
export const useCurrentCity = (): CurrentCity => {
  const config = useAppConfig();
  const chosenId = useCityId();
  const cities = config.data?.cities;
  if (cities === undefined) {
    return config.isError
      ? {
          status: 'error',
          retry: () => {
            void config.refetch();
          },
        }
      : { status: 'loading' };
  }
  const city = cities.find(({ id }) => id === chosenId) ?? cities[0];
  // The config schema asks for at least one city, so this only guards the type.
  return city ? { status: 'ready', city } : { status: 'loading' };
};
