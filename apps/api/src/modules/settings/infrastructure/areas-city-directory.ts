import { areas } from '@uplink/db';
import { and, asc, eq, inArray, isNotNull, isNull, type SQL } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { CityDirectory, OfferedCity } from '../application/ports.ts';

/** Active cities with a centre and a map view, by id, so two locking reads cannot deadlock. */
const readyCitiesQuery = (db: Executor, among?: SQL) =>
  db
    .select({
      id: areas.id,
      name: areas.nameI18n,
      centroid: areas.centroid,
      mapView: areas.mapView,
    })
    .from(areas)
    .where(
      and(
        among,
        eq(areas.kind, 'city'),
        isNull(areas.archivedAt),
        isNotNull(areas.centroid),
        isNotNull(areas.mapView),
      ),
    )
    .orderBy(asc(areas.id));

const offeredCityOf = ({
  id,
  name,
  centroid,
  mapView,
}: Awaited<ReturnType<typeof readyCitiesQuery>>[number]): OfferedCity[] =>
  centroid === null || mapView === null
    ? []
    : [{ id, name, center: centroid, zoom: mapView.zoom, bounds: mapView.bounds }];

/** The ready cities, read from the areas. */
export const createAreasCityDirectory = (executor: () => Executor): CityDirectory => ({
  readyCities: async (ids, { lock } = { lock: false }) => {
    if (ids.length === 0) return [];
    const query = readyCitiesQuery(executor(), inArray(areas.id, [...ids]));
    return (lock ? await query.for('share') : await query).flatMap(offeredCityOf);
  },
  allReadyCities: async () => (await readyCitiesQuery(executor())).flatMap(offeredCityOf),
});
