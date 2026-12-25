'use client';

import { type PaginationState, type SortingState, useTable } from '@tanstack/react-table';
import { useStaffAreas, useStaffListings } from '@uplink/api-client';
import {
  PAGE_LIMIT,
  type Locale,
  type StaffArea,
  type StaffListing,
  type StaffListingSort,
} from '@uplink/contracts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { houseColumns } from './columns';
import { houseTableFeatures, isSortable } from './table-features';
import { DEFAULT_SORT, writeTableQuery } from './table-query';
import { useTableQuery } from './use-table-query';

const NO_HOUSES: StaffListing[] = [];
const NO_AREAS: StaffArea[] = [];

const toSorting = ({ by, order }: StaffListingSort): SortingState => [
  { id: by, desc: order === 'desc' },
];

const fromSorting = (sorting: SortingState): StaffListingSort => {
  const [first] = sorting;
  return first !== undefined && isSortable(first.id)
    ? { by: first.id, order: first.desc ? 'desc' : 'asc' }
    : DEFAULT_SORT;
};

/** The page being shown, kept per search: a new search starts on its first page, with no effect. */
const usePageIndex = (searchKey: string) => {
  const [page, setPage] = useState({ searchKey, index: 0 });
  const index = page.searchKey === searchKey ? page.index : 0;
  return [
    index,
    (next: number) => {
      setPage({ searchKey, index: next });
    },
  ] as const;
};

/**
 * The API searches, filters, sorts and pages (manual sorting and paging); the table shows one
 * page of 50 at a time and asks the API for the next page only when it is opened.
 */
export const useHousesTable = (locale: Locale) => {
  const { t } = useTranslation();
  const controls = useTableQuery();
  const { query, setSort } = controls;
  const listings = useStaffListings(query);
  const areas = useStaffAreas();
  const [pageIndex, setPageIndex] = usePageIndex(writeTableQuery(query).toString());

  const pages = listings.data?.pages;
  const loadedPages = pages?.length ?? 0;
  const rows = pages?.[pageIndex]?.items ?? NO_HOUSES;
  const sorting = useMemo(() => toSorting(query.sort ?? DEFAULT_SORT), [query.sort]);
  const pagination: PaginationState = { pageIndex, pageSize: PAGE_LIMIT.max };
  const areaList = areas.data ?? NO_AREAS;
  const areaMap = useMemo(() => new Map(areaList.map((area) => [area.id, area])), [areaList]);
  const columns = useMemo(() => houseColumns({ t, locale, areas: areaMap }), [t, locale, areaMap]);

  const table = useTable({
    features: houseTableFeatures,
    columns,
    data: rows,
    getRowId: (row) => row.id,
    manualSorting: true,
    manualPagination: true,
    enableSortingRemoval: false,
    enableMultiSort: false,
    pageCount: loadedPages + (listings.hasNextPage ? 1 : 0),
    state: { sorting, pagination },
    onSortingChange: (updater) => {
      setSort(fromSorting(typeof updater === 'function' ? updater(sorting) : updater));
    },
    onPaginationChange: (updater) => {
      setPageIndex((typeof updater === 'function' ? updater(pagination) : updater).pageIndex);
    },
  });

  const goNext = async () => {
    if (pageIndex + 1 >= loadedPages) {
      const result = await listings.fetchNextPage();
      if (result.isError) return;
    }
    table.nextPage();
  };

  return { controls, listings, areas: areaList, table, rows, pageIndex, goNext };
};
