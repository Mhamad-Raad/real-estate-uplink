import { useMapPins } from '@uplink/api-client';
import { toQuery, type SearchFilters } from './filters';
import { useDebounced } from './use-debounced';

const SETTLE_MS = 250;

/**
 * How many houses match, for the "Show 12 houses" button; undefined while it is not known. The map
 * pins hold every match, so they double as the count until the API sends a total.
 */
export const useMatchCount = (cityId: string, filters: SearchFilters): number | undefined => {
  const settled = useDebounced(filters, SETTLE_MS);
  const count = useMapPins(toQuery(cityId, settled)).data?.length;
  // Until the latest change has settled, the count belongs to older filters.
  return settled === filters ? count : undefined;
};
