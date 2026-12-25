import type { SearchFilters } from '../filters';

/** Every part of the filters sheet edits the same draft. */
export type FilterProps = {
  readonly filters: SearchFilters;
  readonly onChange: (filters: SearchFilters) => void;
};
