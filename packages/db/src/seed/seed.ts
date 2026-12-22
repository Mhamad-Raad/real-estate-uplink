import { listingSearchWords } from '@uplink/contracts';
import type { Samples } from '@uplink/contracts/samples';
import { normalizeSearchText } from '@uplink/i18n';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { PgInsertValue, PgTable } from 'drizzle-orm/pg-core';
import type { Database } from '../client.ts';
import {
  areas,
  homeSections,
  leads,
  listings,
  listingScores,
  media,
  settings,
  staff,
  submissions,
  tourHotspots,
  tourLinks,
  tours,
  tourScenes,
} from '../schema/index.ts';
import { agreementRow, listingRow, photoRow, type TourRows, tourRows } from './listing-rows.ts';
import {
  areaRow,
  homeSectionRow,
  leadRow,
  settingsRows,
  staffRow,
  submissionRow,
} from './other-rows.ts';

/** Sample people only ever get numbers from this unused range, so no real person is ever called. */
export const SAMPLE_PHONE = /^\+9647500000\d{3}$/;

export class SeedRefusedError extends Error {
  override readonly name = 'SeedRefusedError';
}

/** Sample data never goes into production, and only uses the fake phone range. */
export const assertSeedAllowed = (nodeEnv: string | undefined, samples: Samples) => {
  if (nodeEnv === 'production') {
    throw new SeedRefusedError('Sample data never goes into a production database.');
  }
  const phones = [
    samples.settings.contact.phone,
    samples.settings.contact.whatsapp,
    ...samples.listings.map(({ owner }) => owner.phone),
    ...samples.leads.flatMap(({ phone }) => (phone === undefined ? [] : [phone])),
    ...samples.submissions.map(({ ownerPhone }) => ownerPhone),
  ];
  if (phones.some((phone) => !SAMPLE_PHONE.test(phone))) {
    throw new SeedRefusedError('A sample phone number is outside the fake range.');
  }
  const unmarked = [
    ...samples.team,
    ...samples.listings,
    ...samples.leads,
    ...samples.submissions,
  ].filter(({ isSample }) => !isSample);
  if (unmarked.length > 0) throw new SeedRefusedError('Every sample row must be marked isSample.');
};

const searchTextOf = (samples: Samples) => {
  const byId = new Map(samples.areas.map((area) => [area.id, area]));
  return (listing: Samples['listings'][number]) =>
    normalizeSearchText(listingSearchWords(listing, byId));
};

/** Moves a code sequence past the numbers the samples used, so new codes never collide. */
const syncSequences = async (tx: Pick<Database, 'execute'>) => {
  await tx.execute(
    sql`select setval('listing_code_seq', coalesce((select max(substring(code from 5)::int) from listings), 0) + 1, false)`,
  );
  await tx.execute(
    sql`select setval('submission_reference_seq', coalesce((select max(substring(reference from 5)::int) from submissions), 0) + 1, false)`,
  );
};

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Adds the rows that are not there yet; a row someone changed since is left as it is. */
const insertNew = async <T extends PgTable>(
  tx: Transaction,
  table: T,
  rows: readonly PgInsertValue<T>[],
) => {
  if (rows.length > 0)
    await tx
      .insert(table)
      .values([...rows])
      .onConflictDoNothing();
};

const seedListings = async (tx: Transaction, samples: Samples, tourSets: readonly TourRows[]) => {
  const searchText = searchTextOf(samples);
  await insertNew(
    tx,
    listings,
    samples.listings.map((listing) => listingRow(listing, searchText(listing))),
  );
  await insertNew(
    tx,
    media,
    samples.listings.flatMap((listing) => [
      ...listing.photos.map((photo, order) => photoRow(photo, { listingId: listing.id }, order)),
      ...[agreementRow(listing)].filter((row) => row !== undefined),
      ...(tourSets.find(({ tour }) => tour.listingId === listing.id)?.panoramas ?? []),
    ]),
  );
  for (const { id, ownerAgreementMediaId } of samples.listings) {
    if (ownerAgreementMediaId === null) continue;
    await tx
      .update(listings)
      .set({ ownerAgreementMediaId })
      .where(and(eq(listings.id, id), isNull(listings.ownerAgreementMediaId)));
  }
  const scores = [...samples.hotScores].map(([listingId, hotScore]) => ({ listingId, hotScore }));
  await insertNew(tx, listingScores, scores);
};

const seedTours = async (tx: Transaction, sets: readonly TourRows[]) => {
  await insertNew(
    tx,
    tours,
    sets.map(({ tour }) => tour),
  );
  await insertNew(
    tx,
    tourScenes,
    sets.flatMap(({ scenes }) => scenes),
  );
  for (const { tour, startSceneId } of sets) {
    await tx
      .update(tours)
      .set({ startSceneId })
      .where(and(eq(tours.id, tour.id ?? ''), isNull(tours.startSceneId)));
  }
  await insertNew(
    tx,
    tourLinks,
    sets.flatMap(({ links }) => links),
  );
  await insertNew(
    tx,
    tourHotspots,
    sets.flatMap(({ hotspots }) => hotspots),
  );
};

const seedPeople = async (tx: Transaction, samples: Samples) => {
  await insertNew(tx, submissions, samples.submissions.map(submissionRow));
  await insertNew(
    tx,
    media,
    samples.submissions.flatMap(({ id, photos }) =>
      photos.map((photo, order) => photoRow(photo, { submissionId: id }, order)),
    ),
  );
  await insertNew(tx, leads, samples.leads.map(leadRow));
};

/**
 * Writes the sample data in one transaction. Samples have fixed ids, so running it again adds
 * nothing and never overwrites a change made since.
 */
export const seedSamples = async (db: Database, samples: Samples) =>
  db.transaction(async (tx) => {
    const tourSets = samples.tours.map(tourRows);
    await insertNew(tx, staff, samples.team.map(staffRow));
    const { cities } = samples.appConfig;
    await insertNew(
      tx,
      areas,
      samples.areas.map((area) => areaRow(area, cities)),
    );
    await insertNew(tx, settings, settingsRows(samples.settings));
    await seedListings(tx, samples, tourSets);
    await seedTours(tx, tourSets);
    await insertNew(tx, homeSections, samples.homeSections.map(homeSectionRow));
    await seedPeople(tx, samples);
    await syncSequences(tx);
  });
