import type { Bbox } from '@uplink/contracts';
import { listings, media, tours, tourScenes } from '@uplink/db';
import { and, eq, exists, gte, inArray, isNotNull, isNull, lte, sql, type SQL } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { InstallmentLimits, PublicHouseFilter } from '../application/public-read-ports.ts';
import { PUBLIC_LISTING_STATUSES } from '../domain/vocabulary.ts';
import { hasWord, inCity } from './listing-search-filters.ts';

// Written into the query, not sent as parameters: it has to be the partial indexes' own condition
// (`PUBLIC` in the schema) for Postgres to use them.
const STATUSES = sql.raw(PUBLIC_LISTING_STATUSES.map((status) => `'${status}'`).join(', '));
const inPublicStatus = sql`${listings.status} in (${STATUSES})`;

/** A photo customers can be shown: ready, public, and with its sizes. */
export const isShownPhoto = and(
  eq(media.kind, 'photo'),
  eq(media.isPrivate, false),
  eq(media.status, 'ready'),
  isNotNull(media.width),
  isNotNull(media.height),
  sql`jsonb_typeof(${media.variants}) = 'array' and ${media.variants} <> '[]'::jsonb`,
);

/**
 * Asked house by house through the media index, never as a join: Postgres guesses that very few
 * photos pass the check on the sizes, and as a join (`exists`) it would start from every photo.
 */
const hasShownPhoto = (db: Executor) => {
  const photo = db
    .select({ one: sql`true` })
    .from(media)
    .where(and(eq(media.listingId, listings.id), isShownPhoto))
    .limit(1);
  return sql`coalesce(${photo}, false)`;
};

/** The houses customers may see. Every public query starts from this. */
export const isPublicHouse = (db: Executor): SQL | undefined =>
  and(
    inPublicStatus,
    isNull(listings.deletedAt),
    isNotNull(listings.publishedAt),
    hasShownPhoto(db),
  );

/** The published tour of a house, when it has rooms. */
const hasTour = (db: Executor) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(tours)
      .innerJoin(tourScenes, eq(tourScenes.tourId, tours.id))
      .where(and(eq(tours.listingId, listings.id), eq(tours.status, 'published'))),
  );

/** The public point in the box, edges included. The exact point is never compared with anything. */
const inBox = ({ west, south, east, north }: Bbox) =>
  sql`ST_Intersects(${listings.publicLocation}::geometry, ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326))`;

type Range = { readonly min?: number | undefined; readonly max?: number | undefined };
type NumberColumn = typeof listings.priceUsdCents | typeof listings.sizeM2;

const inRange = (column: NumberColumn, range: Range | undefined) =>
  and(
    range?.min === undefined ? undefined : gte(column, range.min),
    range?.max === undefined ? undefined : lte(column, range.max),
  );

type AmountColumn = typeof listings.downPayment | typeof listings.monthlyPayment;

/** At most `max` US cents, dinars turned into whole cents the way prices are. */
const atMostUsd = (column: AmountColumn, max: number | undefined, usdToIqd: number) =>
  max === undefined
    ? undefined
    : sql`case ${listings.currency} when 'USD' then ${column}
        else round(${column} * 100::numeric / ${usdToIqd}::int) end <= ${max}::bigint`;

const withinInstallments = (limits: InstallmentLimits | null) =>
  limits === null
    ? undefined
    : and(
        atMostUsd(listings.downPayment, limits.downPaymentMaxUsdCents, limits.usdToIqd),
        atMostUsd(listings.monthlyPayment, limits.monthlyMaxUsdCents, limits.usdToIqd),
      );

const matchesTerms = (filter: PublicHouseFilter) =>
  and(
    filter.deal === undefined ? undefined : eq(listings.deal, filter.deal),
    filter.payment === undefined ? undefined : eq(listings.payment, filter.payment),
    filter.rentPeriod === undefined ? undefined : eq(listings.rentPeriod, filter.rentPeriod),
    inRange(listings.priceUsdCents, filter.priceUsdCents),
    withinInstallments(filter.installments),
  );

/** A farm may have no rooms written down, which counts as none. */
const atLeast = (
  column: typeof listings.bedrooms | typeof listings.bathrooms,
  min: number | undefined,
) => (min === undefined || min === 0 ? undefined : gte(column, min));

const matchesFacts = (filter: PublicHouseFilter) =>
  and(
    filter.propertyTypes === undefined
      ? undefined
      : inArray(listings.propertyType, filter.propertyTypes),
    atLeast(listings.bedrooms, filter.bedroomsMin),
    atLeast(listings.bathrooms, filter.bathroomsMin),
    inRange(listings.sizeM2, filter.sizeM2),
    filter.furnished === undefined ? undefined : eq(listings.furnished, filter.furnished),
    ...(filter.features ?? []).map(
      (feature) => sql`${feature}::feature_code = any(${listings.features})`,
    ),
  );

/** The houses a customer's search finds. */
export const publicWhereOf = (db: Executor, filter: PublicHouseFilter): SQL | undefined =>
  and(
    isPublicHouse(db),
    inCity(db, filter.cityId),
    filter.areaIds === undefined ? undefined : inArray(listings.areaId, filter.areaIds),
    filter.bbox === undefined ? undefined : inBox(filter.bbox),
    filter.hasTour === undefined ? undefined : hasTour(db),
    matchesTerms(filter),
    matchesFacts(filter),
    ...filter.words.map((word) => hasWord(db, word)),
  );
