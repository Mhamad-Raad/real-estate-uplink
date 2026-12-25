import { areas } from '@uplink/db';
import { and, asc, eq, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { AreaListFilter, AreaRepository, StoredAreaFields } from '../application/ports.ts';
import type { Area } from '../domain/area.ts';

type Row = typeof areas.$inferSelect;

const toArea = (row: Row): Area => ({
  id: row.id,
  parentId: row.parentId,
  kind: row.kind,
  name: row.nameI18n,
  aliases: row.aliases,
  centroid: row.centroid,
  mapView: row.mapView,
  archivedAt: row.archivedAt,
  version: row.version,
  updatedAt: row.updatedAt,
});

const toRow = (fields: StoredAreaFields) => ({
  parentId: fields.parentId,
  kind: fields.kind,
  nameI18n: fields.name,
  aliases: [...fields.aliases],
  searchText: fields.searchText,
  centroid: fields.centroid,
  mapView: fields.mapView,
});

const KIND_ORDER = sql`case ${areas.kind} when 'governorate' then 0 when 'city' then 1 else 2 end`;

const whereOf = ({ cityId, activeOnly }: AreaListFilter): SQL | undefined => {
  const city =
    cityId === undefined
      ? undefined
      : or(
          and(eq(areas.id, cityId), eq(areas.kind, 'city')),
          and(eq(areas.parentId, cityId), eq(areas.kind, 'neighborhood')),
        );
  return and(city, activeOnly ? isNull(areas.archivedAt) : undefined);
};

/** Areas in Postgres, on the open transaction when there is one. */
export const createDrizzleAreaRepository = (executor: () => Executor): AreaRepository => {
  const versioned = async (
    id: string,
    version: number,
    set: Partial<typeof areas.$inferInsert>,
  ) => {
    const [row] = await executor()
      .update(areas)
      .set({ ...set, version: sql`${areas.version} + 1`, updatedAt: sql`now()` })
      .where(and(eq(areas.id, id), eq(areas.version, version)))
      .returning();
    return row === undefined ? null : toArea(row);
  };
  return {
    list: async (filter) => {
      const rows = await executor()
        .select()
        .from(areas)
        .where(whereOf(filter))
        .orderBy(KIND_ORDER, sql`${areas.nameI18n} ->> 'ckb'`, asc(areas.id));
      return rows.map(toArea);
    },
    findById: async (id, { lock }) => {
      const query = executor().select().from(areas).where(eq(areas.id, id));
      const [row] = lock ? await query.for('update') : await query;
      return row === undefined ? null : toArea(row);
    },
    hasChildren: async (id, { activeOnly }) => {
      const [row] = await executor()
        .select({ id: areas.id })
        .from(areas)
        .where(and(eq(areas.parentId, id), activeOnly ? isNull(areas.archivedAt) : undefined))
        .limit(1);
      return row !== undefined;
    },
    insert: async (fields) => {
      const [row] = await executor().insert(areas).values(toRow(fields)).returning();
      if (row === undefined) throw new Error('Inserting an area returned no row');
      return toArea(row);
    },
    update: async (id, version, fields) => versioned(id, version, toRow(fields)),
    setArchivedAt: async (id, version, archivedAt) => versioned(id, version, { archivedAt }),
  };
};
