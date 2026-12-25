import {
  dealSchema,
  idSchema,
  lineSchema,
  listingStatusSchema,
  propertyTypeSchema,
  SEARCH_TEXT_LENGTH,
  type StaffListingQuery,
  type StaffListingSort,
  staffListingSortSchema,
} from '@uplink/contracts';
import type { z } from 'zod';

/** The sort the API uses when none is asked for: the latest change first. */
export const DEFAULT_SORT: StaffListingSort = { by: 'updated', order: 'desc' };

/** The URL names of the table's filters, so a view can be shared and survives a reload. */
export const PARAM = {
  status: 'status',
  deal: 'deal',
  propertyType: 'type',
  cityId: 'city',
  areaId: 'area',
  q: 'q',
  sort: 'sort',
} as const;

export type TableFilter = Exclude<keyof typeof PARAM, 'q' | 'sort'>;

const searchTextSchema = lineSchema(SEARCH_TEXT_LENGTH);

/** Text a person typed, ready to search with, or undefined when it is blank or cannot be sent. */
export const searchText = (text: string): string | undefined => {
  const parsed = searchTextSchema.safeParse(text);
  return parsed.success ? parsed.data : undefined;
};

const parseSort = (value: string | null): StaffListingSort | undefined => {
  const [by, order] = (value ?? '').split('_');
  const parsed = staffListingSortSchema.safeParse({ by, order });
  return parsed.success ? parsed.data : undefined;
};

const optional = <Schema extends z.ZodType>(
  schema: Schema,
  value: string | null,
): z.output<Schema> | undefined => {
  if (value === null) return undefined;
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

type Params = { get: (name: string) => string | null };

/** Reads the table's query from the URL. Anything unknown or broken is left out, never trusted. */
export const readTableQuery = (params: Params): StaffListingQuery => {
  const status = optional(listingStatusSchema, params.get(PARAM.status));
  const deal = optional(dealSchema, params.get(PARAM.deal));
  const propertyType = optional(propertyTypeSchema, params.get(PARAM.propertyType));
  const cityId = optional(idSchema, params.get(PARAM.cityId));
  // A neighbourhood is picked inside its city, so it counts only with one.
  const areaId = cityId === undefined ? undefined : optional(idSchema, params.get(PARAM.areaId));
  const q = searchText(params.get(PARAM.q) ?? '');
  const sort = parseSort(params.get(PARAM.sort));
  return {
    ...(status !== undefined && { status }),
    ...(deal !== undefined && { deal }),
    ...(propertyType !== undefined && { propertyType }),
    ...(cityId !== undefined && { cityId }),
    ...(areaId !== undefined && { areaId }),
    ...(q !== undefined && { q }),
    ...(sort !== undefined && { sort }),
  };
};

const isDefaultSort = ({ by, order }: StaffListingSort) =>
  by === DEFAULT_SORT.by && order === DEFAULT_SORT.order;

/** Writes the table's query to URL search params, in a fixed order, leaving defaults out. */
export const writeTableQuery = (query: StaffListingQuery): URLSearchParams => {
  const params = new URLSearchParams();
  const { sort, q, ...filters } = query;
  for (const key of ['status', 'deal', 'propertyType', 'cityId', 'areaId'] as const) {
    const value = filters[key];
    if (value !== undefined) params.set(PARAM[key], value);
  }
  if (q !== undefined) params.set(PARAM.q, q);
  if (sort !== undefined && !isDefaultSort(sort)) {
    params.set(PARAM.sort, `${sort.by}_${sort.order}`);
  }
  return params;
};

/** True when the table shows only some houses, so the empty state can offer to clear. */
export const isFiltered = (query: StaffListingQuery) =>
  Object.entries(query).some(([key, value]) => key !== 'sort' && value !== undefined);
