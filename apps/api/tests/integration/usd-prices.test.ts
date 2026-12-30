import { auditLog, listingPrices, listings, settings } from '@uplink/db';
import type { ListingWrite } from '@uplink/contracts';
import { eq, TransactionRollbackError } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createCreateListing } from '../../src/modules/listings/application/create-listing.ts';
import { listingRowOf } from '../../src/modules/listings/application/listing-row.ts';
import { stamped } from '../../src/modules/listings/domain/listing.ts';
import { toUsdCents } from '../../src/modules/listings/domain/money.ts';
import {
  recomputeUsdPrices,
  recomputeUsdPricesOnce,
} from '../../src/modules/listings/infrastructure/recompute-usd-prices.ts';
import { settingsValues } from '../support/area-fixtures.ts';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { AGENT, OWNER } from '../support/route-database.ts';

const database = await listingDatabase('usd_prices');
const { db, useCases, writes, transactions, stampOf, send } = database;
afterAll(database.close);

const dinars = (ours: number): ListingWrite['price'] => ({
  currency: 'IQD',
  official: ours + 1_000_000,
  ours,
  terms: { kind: 'cash' },
});
const OURS = 210_000_000;
const newHouse = (ours = OURS) =>
  useCases.createListing(as(AGENT), houseIn(uniqueWord(), { price: dinars(ours) }));

const setRate = (usdToIqd: number) =>
  db.update(settings).set({ value: { usdToIqd } }).where(eq(settings.key, 'exchangeRate'));

const centsOf = async (id: string) => {
  const [row] = await db
    .select({ cents: listings.priceUsdCents })
    .from(listings)
    .where(eq(listings.id, id));
  return row?.cents;
};
const wrongPrices = async (usdToIqd: number) => {
  const rows = await db.select().from(listings);
  return rows.filter(
    ({ ourPrice: amount, currency, priceUsdCents }) =>
      priceUsdCents !== toUsdCents({ amount, currency }, usdToIqd),
  );
};

/** A promise and the call that settles it, to hold a write at one point. */
const gate = () => {
  let open = () => {
    /* replaced at once */
  };
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
};

beforeEach(async () => {
  await setRate(1_500);
  await recomputeUsdPrices(db);
});

describe('US prices after the exchange rate changes', () => {
  it('follow a rate saved on the Settings screen, in the public price filter too', async () => {
    const house = await newHouse();
    expect(house.priceUsdCents).toBe(14_000_000);
    const { version } = (await (await send('GET', '/v1/staff/settings', 'owner')).json()) as {
      version: number;
    };
    const body = { ...settingsValues(), usdToIqd: 1_400, version };
    expect((await send('PUT', '/v1/staff/settings', 'owner', body)).status).toBe(200);
    expect(await recomputeUsdPrices(db)).toBe(1);
    expect(await centsOf(house.id)).toBe(15_000_000);
    expect(await wrongPrices(1_400)).toEqual([]);
  });

  it('leave the version, the change time, the price history and the audit log alone', async () => {
    const house = await newHouse();
    const before = await stampOf(house.id);
    const history = () =>
      db.select().from(listingPrices).where(eq(listingPrices.listingId, house.id));
    const audit = () => db.select().from(auditLog).where(eq(auditLog.entityId, house.id));
    const [rows, entries] = [await history(), await audit()];
    await setRate(1_400);
    await recomputeUsdPrices(db);
    expect(await centsOf(house.id)).toBe(15_000_000);
    expect(await stampOf(house.id)).toEqual(before);
    expect([await history(), await audit()]).toEqual([rows, entries]);
    // An edit begun before the rate changed still saves.
    const listing = houseIn('saved after the rate', { price: dinars(OURS) });
    const saved = await useCases.updateListing(as(OWNER), { id: house.id, version: 1, listing });
    expect(saved).toMatchObject({ version: 2, priceUsdCents: 15_000_000 });
  });

  it('do not touch houses that are right already, dollar houses among them', async () => {
    const dollars = await useCases.createListing(as(AGENT), houseIn(uniqueWord()));
    await setRate(1_400);
    await recomputeUsdPrices(db);
    expect(await centsOf(dollars.id)).toBe(dollars.price.ours);
    expect(await recomputeUsdPrices(db)).toBe(0);
  });

  it('round the way the domain does', async () => {
    // 7 and 210,000,007 dinars at 1,400 are exact half cents (0.5 and 15,000,000.5).
    const amounts = [1, 7, 15, 210_000_007, 45, 999, 1_234_567, 210_000_005, 9_999_999_000_000];
    for (const amount of amounts) await newHouse(amount);
    for (const rate of [100, 1_333, 1_400, 1_500, 99_999]) {
      await setRate(rate);
      await recomputeUsdPrices(db);
      expect(await wrongPrices(rate)).toEqual([]);
    }
  });
});

describe('US prices and writes at the same moment', () => {
  it('end right when a house read the old rate and is saved after the recompute', async () => {
    const [read, changed] = [gate(), gate()];
    const create = createCreateListing({
      ...writes,
      exchangeRate: {
        usdToIqd: async () => {
          const rate = await writes.exchangeRate.usdToIqd();
          read.open();
          await changed.opened;
          return rate;
        },
      },
    });
    const saving = create(as(AGENT), houseIn(uniqueWord(), { price: dinars(OURS) }));
    await read.opened;
    await setRate(1_400);
    await recomputeUsdPrices(db);
    changed.open();
    const house = await saving;
    expect(await centsOf(house.id)).toBe(14_000_000);
    expect(await recomputeUsdPrices(db)).toBe(1);
    expect(await centsOf(house.id)).toBe(15_000_000);
  });

  it('end right when a write puts back the US price it read before the recompute', async () => {
    const house = await newHouse();
    const read = await writes.listings.findById(house.id);
    if (read === null) throw new Error('No house');
    await setRate(1_400);
    await recomputeUsdPrices(db);
    // The version did not move, so the write of the whole row goes through, old US price and all.
    const saved = stamped(read, { actorId: OWNER.id, now: new Date() });
    expect(await writes.listings.update(listingRowOf(saved), read.version)).toBe(true);
    expect(await centsOf(house.id)).toBe(14_000_000);
    await recomputeUsdPrices(db);
    expect(await centsOf(house.id)).toBe(15_000_000);
  });

  it('skip a house someone is writing instead of waiting, and take it next time', async () => {
    const [held, free] = [await newHouse(), await newHouse()];
    await setRate(1_400);
    await transactions.run(async () => {
      await database.lockHouse(held.id);
      expect(await recomputeUsdPrices(db)).toBeGreaterThan(0);
      expect(await centsOf(free.id)).toBe(15_000_000);
    });
    expect(await centsOf(held.id)).toBe(14_000_000);
    expect(await recomputeUsdPrices(db)).toBe(1);
    expect(await centsOf(held.id)).toBe(15_000_000);
  });
});

describe('a recompute that is cut short, repeated or doubled', () => {
  it('goes on from where it stopped, at the newest rate', async () => {
    for (let n = 0; n < 5; n += 1) await newHouse(OURS + n * 1_500);
    await setRate(1_400);
    expect(await recomputeUsdPricesOnce(db, 2)).toBe(2);
    await setRate(1_450);
    await recomputeUsdPrices(db, { batchSize: 2 });
    expect(await wrongPrices(1_450)).toEqual([]);
  });

  it('corrects every house once when two workers run it at once', async () => {
    for (let n = 0; n < 20; n += 1) await newHouse(OURS + n * 1_500);
    await setRate(1_400);
    const due = (await wrongPrices(1_400)).length;
    const corrected = await Promise.all([
      recomputeUsdPrices(db, { batchSize: 3 }),
      recomputeUsdPrices(db, { batchSize: 3 }),
    ]);
    expect(await wrongPrices(1_400)).toEqual([]);
    expect(corrected[0] + corrected[1]).toBe(due);
  });

  it('ends at the newest rate with the next run when the rate changed twice meanwhile', async () => {
    for (let n = 0; n < 10; n += 1) await newHouse(OURS + n * 1_500);
    await setRate(1_400);
    const running = recomputeUsdPrices(db, { batchSize: 3 });
    await setRate(1_410);
    await setRate(1_420);
    await running;
    await recomputeUsdPrices(db);
    expect(await wrongPrices(1_420)).toEqual([]);
  });

  it('changes nothing before the settings exist', async () => {
    const house = await newHouse();
    const undone = db.transaction(async (tx) => {
      await tx.delete(settings).where(eq(settings.key, 'exchangeRate'));
      expect(await recomputeUsdPrices(tx)).toBe(0);
      expect(await centsOf(house.id)).toBe(14_000_000);
      tx.rollback();
    });
    await expect(undone).rejects.toThrow(TransactionRollbackError);
  });
});
