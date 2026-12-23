/** A governorate holds cities, a city holds neighbourhoods. */
export type AreaKind = 'governorate' | 'city' | 'neighborhood';

export type AreaName = {
  readonly ckb: string;
  readonly ar?: string | undefined;
  readonly en?: string | undefined;
};

export type GeoPoint = { readonly lat: number; readonly lng: number };

/** Where the map opens for a city. */
export type MapView = {
  readonly zoom: number;
  readonly bounds: {
    readonly west: number;
    readonly south: number;
    readonly east: number;
    readonly north: number;
  };
};

/** What staff write about an area. */
export type AreaFields = {
  readonly parentId: string | null;
  readonly kind: AreaKind;
  readonly name: AreaName;
  readonly aliases: readonly string[];
  readonly centroid: GeoPoint | null;
  readonly mapView: MapView | null;
};

export type Area = AreaFields & {
  readonly id: string;
  readonly archivedAt: Date | null;
  readonly version: number;
  readonly updatedAt: Date;
};

/** The parent each kind sits in; governorates sit in nothing. */
export const PARENT_KIND: Readonly<Record<AreaKind, AreaKind | null>> = {
  governorate: null,
  city: 'governorate',
  neighborhood: 'city',
};

/** The fields an audit entry keeps. `nameI18n` is a place's name, never a person's. */
export const auditSnapshot = (area: Area) => ({
  parentId: area.parentId,
  kind: area.kind,
  nameI18n: area.name,
  aliases: area.aliases,
  centroid: area.centroid,
  mapView: area.mapView,
  archivedAt: area.archivedAt,
});
