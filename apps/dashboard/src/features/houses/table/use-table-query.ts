'use client';

import {
  type StaffListingQuery,
  type StaffListingSort,
  staffListingQuerySchema,
} from '@uplink/contracts';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { readTableQuery, type TableFilter, writeTableQuery } from './table-query';

export type TableQueryControls = {
  readonly query: StaffListingQuery;
  /** Sets one filter; undefined removes it. A new city drops a neighbourhood from another city. */
  readonly setFilter: <Filter extends TableFilter>(
    filter: Filter,
    value: NonNullable<StaffListingQuery[Filter]> | undefined,
  ) => void;
  readonly setSearch: (q: string | undefined) => void;
  readonly setSort: (sort: StaffListingSort) => void;
  /** Keeps the sort, drops every filter and the search text. */
  readonly clear: () => void;
};

type QueryKey = keyof StaffListingQuery;

/** The query without some of its parts, checked again by its schema. */
const omit = (query: StaffListingQuery, keys: readonly QueryKey[]): StaffListingQuery =>
  staffListingQuerySchema.parse(
    Object.fromEntries(Object.entries(query).filter(([key]) => !keys.some((k) => k === key))),
  );

/**
 * The table's filters live in the URL: a view can be shared, and survives a reload. Changes
 * replace the address instead of adding to the history, so Back leaves the table.
 */
export const useTableQuery = (): TableQueryControls => {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const query = useMemo(() => readTableQuery(params), [params]);

  return useMemo(() => {
    const go = (next: StaffListingQuery) => {
      const search = writeTableQuery(next).toString();
      router.replace((search === '' ? pathname : `${pathname}?${search}`) as Route, {
        scroll: false,
      });
    };
    return {
      query,
      setFilter: (filter, value) => {
        // A neighbourhood belongs to its city: changing the city starts its neighbourhoods afresh.
        const next = omit(query, filter === 'cityId' ? [filter, 'areaId'] : [filter]);
        if (value !== undefined) next[filter] = value;
        go(next);
      },
      setSearch: (q) => {
        go(q === undefined ? omit(query, ['q']) : { ...query, q });
      },
      setSort: (sort) => {
        go({ ...query, sort });
      },
      clear: () => {
        go(query.sort === undefined ? {} : { sort: query.sort });
      },
    };
  }, [query, router, pathname]);
};
