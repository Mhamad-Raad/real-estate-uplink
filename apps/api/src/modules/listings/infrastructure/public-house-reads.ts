import type { I18nText } from '@uplink/contracts';
import { areas, listings, media, tours, tourScenes } from '@uplink/db';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type {
  PublicHouse,
  PublicHouseSummary,
  ShownPhotos,
} from '../application/public-read-ports.ts';
import type { ListingPhoto } from '../application/read-ports.ts';
import { isPublicStatus } from '../domain/listing-status.ts';
import { broken, factsOf, priceOf } from './listing-columns.ts';
import { isShownPhoto } from './public-house-filters.ts';

/*
 * The columns public reads select, one by one. Never the exact point, the owner, the notes or the
 * staff who worked on a house: what is not read cannot leak.
 */

const area = alias(areas, 'house_area');
const city = alias(areas, 'house_city');

/** Rooms in the published tour, worked out only for the houses of the page. */
const tourSceneCount = sql<number>`(select count(*)::int from ${tourScenes}
  inner join ${tours} on ${tours.id} = ${tourScenes.tourId}
  where ${tours.listingId} = ${listings.id} and ${tours.status} = 'published')`;

const summaryColumns = {
  id: listings.id,
  code: listings.code,
  status: listings.status,
  propertyType: listings.propertyType,
  title: listings.titleI18n,
  currency: listings.currency,
  officialPrice: listings.officialPrice,
  ourPrice: listings.ourPrice,
  deal: listings.deal,
  payment: listings.payment,
  downPayment: listings.downPayment,
  monthlyPayment: listings.monthlyPayment,
  installmentMonths: listings.installmentMonths,
  rentPeriod: listings.rentPeriod,
  deposit: listings.deposit,
  bedrooms: listings.bedrooms,
  bathrooms: listings.bathrooms,
  sizeM2: listings.sizeM2,
  featuredUntil: listings.featuredUntil,
  publishedAt: listings.publishedAt,
  isSample: listings.isSample,
  areaId: area.id,
  areaName: area.nameI18n,
  cityId: city.id,
  cityName: city.nameI18n,
  tourSceneCount,
};

const pageColumns = {
  ...summaryColumns,
  landM2: listings.landM2,
  floors: listings.floors,
  floorNumber: listings.floorNumber,
  yearBuilt: listings.yearBuilt,
  furnished: listings.furnished,
  description: listings.descriptionI18n,
  features: listings.features,
  deedType: listings.deedType,
  // A hidden house keeps its address in the database.
  address: sql<I18nText | null>`case when ${listings.locationPrecision} = 'exact'
    then ${listings.addressI18n} end`,
  precision: listings.locationPrecision,
  publicPoint: listings.publicLocation,
};

/*
 * Left joins, although a public house always has both: Postgres then finds and orders the houses
 * first and looks up the areas of the page only. As inner joins it guessed far too few houses and
 * sorted a whole city for each page.
 */
const cityOfArea = and(
  eq(city.kind, 'city'),
  sql`${city.id} = case when ${area.kind} = 'city' then ${area.id} else ${area.parentId} end`,
);

/** Houses as lists show them, with their area and city; the caller adds what it looks for. */
export const summaryQuery = <Extra extends Record<string, ReturnType<typeof sql<number | null>>>>(
  db: Executor,
  extra: Extra,
) =>
  db
    .select({ ...summaryColumns, ...extra })
    .from(listings)
    .leftJoin(area, eq(area.id, listings.areaId))
    .leftJoin(city, cityOfArea);

export const pageQuery = (db: Executor) =>
  db
    .select(pageColumns)
    .from(listings)
    .leftJoin(area, eq(area.id, listings.areaId))
    .leftJoin(city, cityOfArea);

type PageRow = Awaited<ReturnType<typeof pageQuery>>[number];
type SummaryRow = Pick<PageRow, keyof typeof summaryColumns>;

const placeOf = (id: string | null, name: I18nText | null) =>
  id === null || name === null ? broken('public outside a city') : { id, name };

const commonOf = (row: SummaryRow) => ({
  id: row.id,
  code: row.code,
  status: isPublicStatus(row.status) ? row.status : broken('not a public status'),
  propertyType: row.propertyType,
  title: row.title,
  area: placeOf(row.areaId, row.areaName),
  city: placeOf(row.cityId, row.cityName),
  price: priceOf(row),
  tourSceneCount: row.tourSceneCount,
  featuredUntil: row.featuredUntil,
  publishedAt: row.publishedAt ?? broken('public without a publish time'),
  isSample: row.isSample,
});

export const houseOf = (row: PageRow, photos: ShownPhotos): PublicHouse => ({
  ...commonOf(row),
  facts: factsOf(row),
  photos,
  description: row.description,
  address: row.address,
  features: row.features,
  deedType: row.deedType,
  place: { precision: row.precision, publicPoint: row.publicPoint },
});

/** The first shown photo of each house, in one query. */
const coversOf = async (db: Executor, listingIds: readonly string[]) => {
  const covers = new Map<string, ListingPhoto>();
  if (listingIds.length === 0) return covers;
  const rows = await db
    .selectDistinctOn([media.listingId], {
      listingId: media.listingId,
      id: media.id,
      width: media.width,
      height: media.height,
      placeholder: media.placeholder,
      variants: media.variants,
    })
    .from(media)
    .where(and(inArray(media.listingId, [...listingIds]), isShownPhoto))
    .orderBy(asc(media.listingId), asc(media.sortOrder), asc(media.id));
  for (const { listingId, id, width, height, placeholder, variants } of rows) {
    if (listingId === null || width === null || height === null || variants === null) continue;
    covers.set(listingId, { id, width, height, placeholder, variants });
  }
  return covers;
};

/** Houses of selected rows with their covers; one whose last photo went meanwhile is left out. */
export const summariesOf = async (
  db: Executor,
  rows: readonly SummaryRow[],
): Promise<PublicHouseSummary[]> => {
  const covers = await coversOf(
    db,
    rows.map(({ id }) => id),
  );
  return rows.flatMap((row) => {
    const cover = covers.get(row.id);
    if (cover === undefined) return [];
    const { sizeM2 } = row;
    const facts = {
      bedrooms: row.bedrooms ?? undefined,
      bathrooms: row.bathrooms ?? undefined,
      sizeM2,
    };
    return [{ ...commonOf(row), facts, cover }];
  });
};
