import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { MIGRATIONS_FOLDER } from '../src/migrate.ts';

const LAST_BEFORE = '0009_backups';
const DATABASE = 'before_tour_imports';

type Journal = { readonly entries: readonly { readonly tag: string }[] };

/** The migrations up to the one before, as a server that is behind has them. */
const migrationsBefore = () => {
  const folder = mkdtempSync(join(tmpdir(), 'uplink-migrations-'));
  cpSync(MIGRATIONS_FOLDER, folder, { recursive: true });
  const file = join(folder, 'meta/_journal.json');
  const journal = JSON.parse(readFileSync(file, 'utf8')) as Journal;
  const last = journal.entries.findIndex(({ tag }) => tag === LAST_BEFORE);
  const entries = journal.entries.slice(0, last + 1);
  writeFileSync(file, JSON.stringify({ ...journal, entries }));
  return folder;
};

const folder = migrationsBefore();
let client: pg.Client;

beforeAll(async () => {
  const admin = new pg.Client({ connectionString: inject('databaseUrl') });
  await admin.connect();
  await admin.query(`create database ${DATABASE}`);
  await admin.end();
  const url = new URL(inject('databaseUrl'));
  url.pathname = `/${DATABASE}`;
  client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  await migrate(drizzle({ client }), { migrationsFolder: folder });
});
afterAll(async () => {
  await client.end();
  rmSync(folder, { recursive: true });
});

/** A house with a draft of one room, whose images were kept on the room then. */
const addHouseWithDraft = async (isSample: boolean) => {
  const code = isSample ? 'UPL-7001' : 'UPL-7002';
  await client.query(
    `with author as (
       insert into staff (name, email, role) values ('Test', '${code}@example.com', 'agent') returning id
     ), area as (
       insert into areas (kind, name_i18n, centroid)
       values ('city', '{"ckb":"x"}', 'SRID=4326;POINT(45 35)') returning id
     ), house as (
       insert into listings (code, property_type, deal, payment, currency, official_price, our_price,
         price_usd_cents, owner_name, owner_phone, size_m2, furnished, location, public_location, area_id, title_i18n,
         description_i18n, created_by, updated_by, is_sample)
       select '${code}', 'house', 'sale', 'cash', 'USD', 2, 1, 1, 'Test', '+9647500000999', 100, false,
         'SRID=4326;POINT(45 35)', 'SRID=4326;POINT(45 35)', area.id, '{"ckb":"x"}', '{"ckb":"x"}',
         author.id, author.id, $1 from author, area returning id
     ), room as (
       insert into media (listing_id, kind, storage_key, status)
       select id, 'panorama', 'rooms/${code}', 'ready' from house returning id
     ), tour as (
       insert into tours (listing_id) select id from house returning id
     )
     insert into tour_scenes (tour_id, media_id, key, name_i18n, tiles)
     select tour.id, room.id, 'room-1', '{"ckb":"x"}', '{}' from tour, room`,
    [isSample],
  );
};
const migrateOn = () => migrate(drizzle({ client }), { migrationsFolder: MIGRATIONS_FOLDER });

describe('the tour imports migration', () => {
  it('stops for a tour staff made, also a draft, and changes nothing', async () => {
    await addHouseWithDraft(true);
    await addHouseWithDraft(false);
    await expect(migrateOn()).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/not a sample.*: UPL-7002$/) as unknown },
    });
    const { rows } = await client.query('select tiles from tour_scenes');
    expect(rows).toHaveLength(2);
  });

  it('removes the tours of sample houses, which the seed adds again', async () => {
    await client.query(
      'delete from tours where listing_id in (select id from listings where not is_sample)',
    );
    await migrateOn();
    expect((await client.query('select id from tours')).rows).toEqual([]);
  });
});
