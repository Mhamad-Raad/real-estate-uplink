import type { LngLat } from '@maplibre/maplibre-react-native';

export type PressedFeature =
  | {
      readonly kind: 'cluster';
      readonly clusterId: number;
      readonly count: number;
      readonly lngLat: LngLat;
    }
  | {
      readonly kind: 'pin';
      readonly id: string;
      /** Of the soft circle, as in `PinProperties`. Only for a place that is approximate. */
      readonly softRadius?: number;
    };

const pointOf = (geometry: GeoJSON.Geometry): LngLat | undefined => {
  if (geometry.type !== 'Point') return undefined;
  const [lng, lat] = geometry.coordinates;
  return lng === undefined || lat === undefined ? undefined : [lng, lat];
};

const read = (feature: GeoJSON.Feature): PressedFeature | undefined => {
  const properties: Record<string, unknown> = feature.properties ?? {};
  const { cluster_id: clusterId, point_count: count, id, precision, radius } = properties;
  if (properties.cluster === true && typeof clusterId === 'number' && typeof count === 'number') {
    const lngLat = pointOf(feature.geometry);
    return lngLat && { kind: 'cluster', clusterId, count, lngLat };
  }
  if (typeof id !== 'string') return undefined;
  const isSoft = precision === 'approximate' && typeof radius === 'number';
  return { kind: 'pin', id, ...(isSoft && { softRadius: radius }) };
};

/** The first cluster or pin under a tap. The map lists the top-most feature first. */
export const pressedFeature = (features: readonly GeoJSON.Feature[]) => {
  for (const feature of features) {
    const pressed = read(feature);
    if (pressed) return pressed;
  }
  return undefined;
};

/**
 * The first of a cluster's houses when they all share one point, such as flats at one address. No
 * zoom can part those. Undefined when zooming helps.
 */
export const firstOfStack = (houses: readonly GeoJSON.Feature[]) => {
  const [first] = houses;
  const point = first && pointOf(first.geometry);
  if (!point) return undefined;
  const isStack = houses.every(({ geometry }) => {
    const other = pointOf(geometry);
    return other?.[0] === point[0] && other[1] === point[1];
  });
  const house = read(first);
  return isStack && house?.kind === 'pin' ? house.id : undefined;
};

type Cluster = Extract<PressedFeature, { kind: 'cluster' }>;

/** The cluster with the most houses among those on screen. Ties go to the first one listed. */
export const largestCluster = (features: readonly GeoJSON.Feature[]) =>
  features
    .map(read)
    .filter((feature): feature is Cluster => feature?.kind === 'cluster')
    .reduce<Cluster | undefined>(
      (largest, cluster) => (largest && largest.count >= cluster.count ? largest : cluster),
      undefined,
    );

/** Zooms just far enough for a cluster to fall apart, never past what the tiles can show. */
export const clusterZoom = (expansionZoom: number, maxZoom: number) =>
  Math.min(Math.max(expansionZoom, 0), maxZoom);
