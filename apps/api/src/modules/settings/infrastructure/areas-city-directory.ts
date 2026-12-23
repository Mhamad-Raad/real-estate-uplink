import { areas } from '@uplink/db';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { CityDirectory } from '../application/ports.ts';

/** Active cities with a centre and a map view, read from the areas. */
export const createAreasCityDirectory = (executor: () => Executor): CityDirectory => ({
  readyCities: async (ids) => {
    if (ids.length === 0) return [];
    const rows = await executor()
      .select({
        id: areas.id,
        name: areas.nameI18n,
        centroid: areas.centroid,
        mapView: areas.mapView,
      })
      .from(areas)
      .where(
        and(
          inArray(areas.id, [...ids]),
          eq(areas.kind, 'city'),
          isNull(areas.archivedAt),
          isNotNull(areas.centroid),
          isNotNull(areas.mapView),
        ),
      );
    return rows.flatMap(({ id, name, centroid, mapView }) =>
      centroid === null || mapView === null
        ? []
        : [{ id, name, center: centroid, zoom: mapView.zoom, bounds: mapView.bounds }],
    );
  },
});
