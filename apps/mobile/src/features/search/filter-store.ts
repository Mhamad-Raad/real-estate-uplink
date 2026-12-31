import { create } from 'zustand';
import { EMPTY_FILTERS, setFilter, type SearchFilters } from './filters';

export type ResultsView = 'list' | 'map';

type FilterState = {
  readonly filters: SearchFilters;
  /** The city the filters were set in; its areas mean nothing in another one. */
  readonly cityId: string | null;
  readonly view: ResultsView;
  readonly setFilters: (filters: SearchFilters, cityId: string) => void;
  readonly setView: (view: ResultsView) => void;
  /** Looks in the whole city again. */
  readonly dropMapArea: () => void;
};

/**
 * The search while the app is open. It lives in memory only: a fresh start begins with no
 * filters, as the plan asks.
 */
export const useFilterStore = create<FilterState>()((set) => ({
  filters: EMPTY_FILTERS,
  cityId: null,
  view: 'list',
  setFilters: (filters, cityId) => {
    set({ filters, cityId });
  },
  setView: (view) => {
    set({ view });
  },
  dropMapArea: () => {
    set(({ filters }) => ({ filters: setFilter(filters, 'bbox', undefined) }));
  },
}));

/** Filters set in another city lose their areas and their part of the map, which belong to that city. */
export const filtersIn = (filters: SearchFilters, setIn: string | null, cityId: string) =>
  setIn === null || setIn === cityId
    ? filters
    : setFilter(setFilter(filters, 'areaIds', undefined), 'bbox', undefined);

/** The filters for the city on screen, and a way to change them there. */
export const useCityFilters = (cityId: string) => {
  const stored = useFilterStore((state) => state.filters);
  const setIn = useFilterStore((state) => state.cityId);
  const setFilters = useFilterStore((state) => state.setFilters);
  return {
    filters: filtersIn(stored, setIn, cityId),
    setFilters: (filters: SearchFilters) => {
      setFilters(filters, cityId);
    },
  };
};
