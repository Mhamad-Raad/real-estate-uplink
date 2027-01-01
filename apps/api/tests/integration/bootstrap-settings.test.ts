import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { areas, auditLog, settings } from '@uplink/db';
import { createScratchDatabase } from '@uplink/db/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { createDrizzleTransactions } from '../../src/shared/infrastructure/drizzle-transactions.ts';
import { wireSettingsBootstrap } from '../../src/wiring.ts';
import {
  city,
  CITY_ID,
  governorate,
  GOVERNORATE_ID,
  settingsValues,
} from '../support/area-fixtures.ts';
import { memoryLogger } from '../support/logger.ts';

// The script as staging runs it, on a database that has areas but no settings yet.

const { appUrl } = await createScratchDatabase(inject('ownerUrl'), 'bootstrap_settings');
const { db, close } = connectDatabase(
  { DATABASE_URL: appUrl, DATABASE_POOL_MAX: 4 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const areaRow = ({ id, parentId, kind, name, centroid, mapView }: ReturnType<typeof city>) => ({
  id,
  parentId,
  kind,
  nameI18n: name,
  centroid,
  mapView,
});
beforeAll(async () => {
  await db.insert(areas).values([governorate(), city()].map(areaRow));
});

const run = (args: readonly string[]) =>
  new Promise<{ code: number; out: string; err: string }>((resolve) => {
    const env = {
      PATH: process.env.PATH,
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATABASE_URL: appUrl,
      AUTH_SECRET: randomBytes(48).toString('base64'),
    };
    execFile('node', ['src/bootstrap-settings.ts', ...args], { env }, (error, out, err) => {
      resolve({ code: typeof error?.code === 'number' ? error.code : 0, out, err });
    });
  });

const argsWith = (change: Record<string, string> = {}) =>
  Object.entries({
    phone: '+9647500000100',
    whatsapp: '+9647500000101',
    email: 'hello.sample@example.com',
    'min-ios': '1.0.0',
    'min-android': '1.0.0',
    'usd-to-iqd': '1500',
    city: CITY_ID,
    ...change,
  }).map(([name, value]) => `--${name}=${value}`);

const rows = () => db.select().from(settings).orderBy(settings.key);

/** How the work ended: written, or the error it failed with. */
const outcomeOf = (work: () => Promise<unknown>) =>
  work().then(
    () => 'written',
    (error: unknown) => error,
  );

describe('the first settings', () => {
  it('are refused when a value is wrong, naming the field and not the value', async () => {
    const result = await run(argsWith({ phone: '12345', 'usd-to-iqd': 'many' }));
    expect(result.code).toBe(1);
    expect(result.err).toMatch(/contact\.phone[\s\S]*usdToIqd/);
    expect(result.err).not.toContain('12345');
    expect(await rows()).toEqual([]);
  });

  it('are refused with a city that is not ready', async () => {
    const result = await run(argsWith({ city: GOVERNORATE_ID }));
    expect(result.code).toBe(1);
    expect(result.err).toContain('city_not_ready');
    expect(await rows()).toEqual([]);
  });

  it('lists the cities that can be offered, with their ids', async () => {
    const { code, out } = await run(['--list-cities']);
    expect(code).toBe(0);
    expect(out).toContain(CITY_ID);
    expect(out).toContain('Slemani');
    expect(out).not.toContain(GOVERNORATE_ID);
  });

  it('are written once and audited; a second run changes nothing', async () => {
    const first = await run(argsWith());
    expect(first).toMatchObject({ code: 0, err: '' });
    const written = await rows();
    expect(written.map(({ key, version, updatedBy }) => [key, version, updatedBy])).toEqual(
      ['cities', 'contact', 'exchangeRate', 'featureFlags', 'minSupportedVersion'].map((key) => [
        key,
        1,
        null,
      ]),
    );
    const again = await run(argsWith({ 'usd-to-iqd': '1310' }));
    expect(again.code).toBe(1);
    expect(again.err).toContain('already');
    expect(await rows()).toEqual(written);
    const entries = await db.select().from(auditLog);
    expect(entries.map(({ action, actorId }) => [action, actorId])).toEqual([
      ['settings.create', null],
    ]);
    expect(JSON.stringify(entries)).not.toContain('+9647500000100');
  });

  it('never fill in around rows that exist, and undo the whole write', async () => {
    await db.delete(settings).where(eq(settings.key, 'contact'));
    const before = await rows();
    const result = await run(argsWith());
    expect(result.code).toBe(1);
    expect(result.err).toContain('incomplete');
    expect(result.err).not.toContain('change them');
    expect(await rows()).toEqual(before);
  });

  it('are written by one of two runs at once', async () => {
    await db.delete(settings);
    const { bootstrapSettings } = wireSettingsBootstrap(db, { now: () => new Date() });
    const values = [1_500, 1_310].map((usdToIqd) => ({ ...settingsValues(), usdToIqd }));
    const results = await Promise.allSettled(values.map((value) => bootstrapSettings(value)));
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await rows()).map(({ version }) => version)).toEqual([1, 1, 1, 1, 1]);
  });

  it('wait for a city being archived, then refuse it', async () => {
    await db.delete(settings);
    const { bootstrapSettings } = wireSettingsBootstrap(db, { now: () => new Date() });
    const { transactions, executor } = createDrizzleTransactions(db);
    let writing: Promise<unknown> = Promise.resolve();
    await transactions.run(async () => {
      await executor().update(areas).set({ archivedAt: new Date() }).where(eq(areas.id, CITY_ID));
      writing = outcomeOf(() => bootstrapSettings(settingsValues()));
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(await writing).toMatchObject({ rule: 'city_not_ready' });
    expect(await rows()).toEqual([]);
  });
});
