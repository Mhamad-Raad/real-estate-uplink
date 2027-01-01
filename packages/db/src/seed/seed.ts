import { listingOwnSearchWords } from '@uplink/contracts';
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

export type SeedTarget = {
  readonly nodeEnv: string | undefined;
  /** The address of the database the samples would go into. */
  readonly databaseUrl: string;
  /** `yes` lets the samples into a database on another machine, such as staging. */
  readonly seedSamples: string | undefined;
};

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

// A connection string can name its server in the query too (`?host=…`), which wins over the host
// part, so such an address never counts as local.
const HOST_PARAMS = ['host', 'hostaddr'];

const isLocal = (databaseUrl: string) => {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    // Not chained: the parse error repeats the address, and the address holds the password.
    throw new SeedRefusedError('DATABASE_MIGRATION_URL is not a valid URL.');
  }
  return LOCAL_HOSTS.has(url.hostname) && !HOST_PARAMS.some((name) => url.searchParams.has(name));
};

/**
 * Sample data never goes into production: not when NODE_ENV says so, and not into a database on
 * another machine unless SEED_SAMPLES=yes says it is meant to (a staging server). It also uses
 * only the fake phone range, and every row is marked as a sample.
 */
export const assertSeedAllowed = (target: SeedTarget, samples: Samples) => {
  if (target.nodeEnv === 'production') {
    throw new SeedRefusedError('Sample data never goes into a production database.');
  }
  if (!isLocal(target.databaseUrl) && target.seedSamples !== 'yes') {
    throw new SeedRefusedError(
      'The database is not on this computer. Set SEED_SAMPLES=yes to seed it anyway.',
    );
  }
  const phones = [
    samples.settings.contact.phone,
    samples.settings.contact.whatsapp,
    ...samples.listings.map(({ owner }) => owner?.phone ?? ''),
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

const seedListings = async (tx: Transaction, samples: Samples) => {
  // The same search text the API writes: title and code (areas are found by their own).
  await insertNew(
    tx,
    listings,
    samples.listings.map((listing) =>
      listingRow(listing, normalizeSearchText(listingOwnSearchWords(listing))),
    ),
  );
  await insertNew(
    tx,
    media,
    samples.listings.flatMap((listing) => [
      ...listing.photos.map((photo, order) => photoRow(photo, { listingId: listing.id }, order)),
      ...[agreementRow(listing)].filter((row) => row !== undefined),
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

/**
 * The tours of houses that have none. A tour that is there stays whole as it is: staff may have
 * saved it or imported a folder over it, and rooms added beside theirs would belong to no one.
 */
const seedTours = async (tx: Transaction, all: readonly TourRows[]) => {
  if (all.length === 0) return;
  const added = await tx
    .insert(tours)
    .values(all.map(({ tour }) => tour))
    .onConflictDoNothing()
    .returning({ id: tours.id });
  const sets = all.filter(({ tour }) => added.some(({ id }) => id === tour.id));
  await insertNew(
    tx,
    media,
    sets.flatMap(({ panoramas }) => panoramas),
  );
  await insertNew(
    tx,
    tourScenes,
    sets.flatMap(({ scenes }) => scenes),
  );
  for (const { tour, startSceneId } of sets) {
    await tx.update(tours).set({ startSceneId }).where(eq(tours.id, tour.id));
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
    await insertNew(tx, staff, samples.team.map(staffRow));
    await insertNew(tx, areas, samples.areas.map(areaRow));
    await insertNew(tx, settings, settingsRows(samples.settings));
    await seedListings(tx, samples);
    await seedTours(tx, samples.tours.map(tourRows));
    await insertNew(tx, homeSections, samples.homeSections.map(homeSectionRow));
    await seedPeople(tx, samples);
    await syncSequences(tx);
  });
