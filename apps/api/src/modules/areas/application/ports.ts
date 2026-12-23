import type { Area, AreaFields } from '../domain/area.ts';

/** The fields saved for an area: what staff wrote, plus its normalised search text. */
export type StoredAreaFields = AreaFields & { readonly searchText: string };

export type AreaListFilter = {
  /** One city: the city itself and the neighbourhoods in it. */
  readonly cityId?: string;
  readonly activeOnly: boolean;
};

/**
 * Where areas are kept. Writes with a version only change the row when it still has that
 * version, and answer null otherwise.
 */
export type AreaRepository = {
  readonly list: (filter: AreaListFilter) => Promise<Area[]>;
  /** `lock` holds the row until the open unit of work ends, so checks on it stay true. */
  readonly findById: (id: string, options: { readonly lock: boolean }) => Promise<Area | null>;
  readonly hasChildren: (id: string, options: { readonly activeOnly: boolean }) => Promise<boolean>;
  readonly insert: (fields: StoredAreaFields) => Promise<Area>;
  readonly update: (id: string, version: number, fields: StoredAreaFields) => Promise<Area | null>;
  readonly setArchivedAt: (
    id: string,
    version: number,
    archivedAt: Date | null,
  ) => Promise<Area | null>;
};

/** Whether houses or owner submissions point at an area. */
export type AreaUsage = {
  readonly isInUse: (areaId: string) => Promise<boolean>;
};

/** Whether the app offers a city, from the settings. */
export type OfferedCities = {
  /** `lock` holds the list until the open unit of work ends. */
  readonly isOffered: (cityId: string, options: { readonly lock: boolean }) => Promise<boolean>;
};
