import {
  createColumnHelper,
  metaHelper,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
} from '@tanstack/react-table';
import type { StaffListing } from '@uplink/contracts';

export type HouseColumnMeta = {
  /** Numbers line up at the end of the cell (DESIGN §4). */
  readonly align?: 'end';
  /** Read by screen readers instead of the header, when the header shows no words. */
  readonly label?: string;
};

/**
 * Sorting and paging only. Both are done by the API (manual), so no client row models are
 * registered and nothing is sorted twice.
 */
export const houseTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  columnMeta: metaHelper<HouseColumnMeta>(),
});

export const houseColumn = createColumnHelper<typeof houseTableFeatures, StaffListing>();

/** The columns the API can sort by; the column ids match `staffListingSortSchema`. */
export const SORTABLE = ['code', 'price', 'updated'] as const;
export type SortableColumn = (typeof SORTABLE)[number];

export const isSortable = (id: string): id is SortableColumn =>
  SORTABLE.some((column) => column === id);
