import { areas, listings } from '@uplink/db';
import { and, eq, isNull, like, or, sql, type SQL } from 'drizzle-orm';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { ViewScope } from '../../../shared/kernel/permissions/index.ts';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { StaffListingFilter } from '../application/read-ports.ts';

/*
 * Every condition on another table is `area_id = any(array(select …))`: Postgres runs the area
 * query once, then serves `area_id` from its index and the house's own words from the trigram
 * index, OR-ing the two bitmaps. A join or a correlated subquery would scan every house instead.
 */

/** `word` anywhere in a text, as a LIKE pattern, so the trigram indexes can serve it. */
const containing = (word: string) => `%${word.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;

const inAreas = (areaIds: SQL) => sql`${listings.areaId} = any(array(${areaIds}))`;

/** The areas named by `pattern`, and the neighbourhoods of cities named by it. */
const areasNamed = (db: Executor, pattern: string) => {
  const named = db.select({ id: areas.id }).from(areas).where(like(areas.searchText, pattern));
  return db
    .select({ id: areas.id })
    .from(areas)
    .where(
      or(
        like(areas.searchText, pattern),
        and(eq(areas.kind, 'neighborhood'), sql`${areas.parentId} = any(array(${named}))`),
      ),
    )
    .getSQL();
};

/** A word is in the house's own text (title and code), its area's, or its city's. */
export const hasWord = (db: Executor, word: string) => {
  const pattern = containing(word);
  return or(like(listings.searchText, pattern), inAreas(areasNamed(db, pattern)));
};

/** Houses in the city itself or in one of its neighbourhoods. */
export const inCity = (db: Executor, cityId: string) =>
  inAreas(
    db
      .select({ id: areas.id })
      .from(areas)
      .where(
        or(
          and(eq(areas.id, cityId), eq(areas.kind, 'city')),
          and(eq(areas.parentId, cityId), eq(areas.kind, 'neighborhood')),
        ),
      )
      .getSQL(),
  );

const inScope = (scope: ViewScope) => {
  switch (scope.kind) {
    case 'all':
      return undefined;
    case 'assignedTo':
      return eq(listings.photographerId, scope.staffId);
    default:
      return assertNever(scope);
  }
};

/** The houses a staff list shows: not deleted, in the actor's scope, and matching the filter. */
export const whereOf = (
  db: Executor,
  filter: StaffListingFilter,
  scope: ViewScope,
): SQL | undefined =>
  and(
    isNull(listings.deletedAt),
    inScope(scope),
    filter.status === undefined ? undefined : eq(listings.status, filter.status),
    filter.deal === undefined ? undefined : eq(listings.deal, filter.deal),
    filter.propertyType === undefined ? undefined : eq(listings.propertyType, filter.propertyType),
    filter.areaId === undefined ? undefined : eq(listings.areaId, filter.areaId),
    filter.code === undefined ? undefined : eq(listings.code, filter.code),
    filter.cityId === undefined ? undefined : inCity(db, filter.cityId),
    ...filter.words.map((word) => hasWord(db, word)),
  );
