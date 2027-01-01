import type { GroupChange, Settings, SettingsGroup, SettingsValues } from '../domain/settings.ts';

/** `complete`: every row was there already. `incomplete`: only some were. */
export type SettingsCreation = 'created' | 'complete' | 'incomplete';

export type SettingsRepository = {
  /** Null until every group has been written once. `lock` holds the rows until the work ends. */
  readonly load: (options: { readonly lock: boolean }) => Promise<Settings | null>;
  /**
   * Writes the given groups of `values` over their rows, each with its change stamp. It never
   * adds a row: a save follows a full `load`, so every row exists. A row is written only while
   * its version is below the new one; answers false when any row was not, so the caller undoes
   * the work.
   */
  readonly save: (
    values: SettingsValues,
    changes: readonly (GroupChange & { readonly group: SettingsGroup })[],
  ) => Promise<boolean>;
  /**
   * Writes the first row of every group with one stamp; a row that exists is never changed.
   * Unless it answers `created`, the caller undoes the work.
   */
  readonly create: (values: SettingsValues, stamp: GroupChange) => Promise<SettingsCreation>;
};

/** A city as the app gets it: its name, centre and map view. */
export type OfferedCity = {
  readonly id: string;
  readonly name: {
    readonly ckb: string;
    readonly ar?: string | undefined;
    readonly en?: string | undefined;
  };
  readonly center: { readonly lat: number; readonly lng: number };
  readonly zoom: number;
  readonly bounds: {
    readonly west: number;
    readonly south: number;
    readonly east: number;
    readonly north: number;
  };
};

/** Reads cities from the areas: only active cities with a centre and a map view. */
export type CityDirectory = {
  /** With `lock` the cities cannot be archived or changed until the work ends. */
  readonly readyCities: (
    ids: readonly string[],
    options?: { readonly lock: boolean },
  ) => Promise<OfferedCity[]>;
  /** Every ready city, on offer or not. */
  readonly allReadyCities: () => Promise<OfferedCity[]>;
};
