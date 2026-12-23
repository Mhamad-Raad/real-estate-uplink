import { useAppConfig } from '@uplink/api-client';
import type { City } from '@uplink/contracts';
import { create } from 'zustand';

type CityChoice = {
  readonly cityId: string | undefined;
  readonly chooseCity: (cityId: string) => void;
};

/**
 * The city picked on this phone. The first-launch city screen and Home's city switch call
 * `chooseCity`; until one has, the first city the API lists is shown.
 */
export const useCityChoice = create<CityChoice>()((set) => ({
  cityId: undefined,
  chooseCity: (cityId) => {
    set({ cityId });
  },
}));

export type CurrentCity =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly retry: () => void }
  | { readonly status: 'ready'; readonly city: City };

/** The one city Home, search and the map show (PLAN §9). */
export const useCurrentCity = (): CurrentCity => {
  const config = useAppConfig();
  const chosenId = useCityChoice((state) => state.cityId);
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
