import { create } from 'zustand';
import { EMPTY_FILTERS, type SearchFilters } from './filters';

export type ResultsView = 'list' | 'map';

type FilterState = {
  readonly filters: SearchFilters;
  readonly view: ResultsView;
  readonly setFilters: (filters: SearchFilters) => void;
  readonly setView: (view: ResultsView) => void;
};

/**
 * The search while the app is open. It lives in memory only: a fresh start begins with no
 * filters, as the plan asks.
 */
export const useFilterStore = create<FilterState>()((set) => ({
  filters: EMPTY_FILTERS,
  view: 'list',
  setFilters: (filters) => {
    set({ filters });
  },
  setView: (view) => {
    set({ view });
  },
}));
