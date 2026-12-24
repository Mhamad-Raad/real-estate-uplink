import type { ListingWrite } from '@uplink/contracts';
import { auditLog, listingPrices, listings } from '@uplink/db';
import { normalizeSearchText } from '@uplink/i18n';
import { asc, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { createCreateListing } from '../../src/modules/listings/application/create-listing.ts';
import { createSetListingPrices } from '../../src/modules/listings/application/set-listing-prices.ts';
import { createUpdateListing } from '../../src/modules/listings/application/update-listing.ts';
import { VersionConflictError } from '../../src/shared/kernel/errors.ts';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { AGENT } from '../support/route-database.ts';

const database = await listingDatabase('listing_persistence');
const { db, useCases, writes, locationOf, versionOf } = database;
afterAll(database.close);

const failing = () => Promise.reject(new Error('down'));

describe('Drizzle listings', () => {
  it('adds a house with its code, derived columns, first prices and audit entry', async () => {
    const word = uniqueWord();
    const created = await useCases.createListing(as(AGENT), houseIn(`Villa ${word}`));
    expect(created.code).toMatch(/^UPL-\d{4,}$/);
    const [row] = await db.select().from(listings).where(eq(listings.id, created.id));
    expect(row).toMatchObject({ deal: 'sale', payment: 'cash', version: 1, status: 'draft' });
    expect(row?.searchText).toContain(word);
    expect(row?.searchText).toContain(normalizeSearchText(created.code));
    const prices = await db
      .select({ field: listingPrices.field, old: listingPrices.oldValue })
      .from(listingPrices)
      .where(eq(listingPrices.listingId, created.id))
      .orderBy(asc(listingPrices.field));
    expect(prices).toEqual([
      { field: 'official_price', old: null },
      { field: 'our_price', old: null },
    ]);
    const audit = await db.select().from(auditLog).where(eq(auditLog.entityId, created.id));
    expect(audit.map(({ action }) => action)).toEqual(['listing.create']);
  });

  it('reads back exactly the house it saved', async () => {
    const created = await useCases.createListing(as(AGENT), houseIn(uniqueWord()));
    const view = await useCases.getListing(as(AGENT), created.id);
    expect(view.listing).toEqual(created);
    expect(view.showsPrivate).toBe(true);
  });

  it('never stores the exact point as the public one for an approximate place', async () => {
    const approximate = await useCases.createListing(
      as(AGENT),
      houseIn(uniqueWord(), { locationPrecision: 'approximate' }),
    );
    const exact = await useCases.createListing(
      as(AGENT),
      houseIn(uniqueWord(), { locationPrecision: 'exact' }),
    );
    expect(await locationOf(approximate.id)).toEqual({ same: false });
    expect(await locationOf(exact.id)).toEqual({ same: true });
  });

  it('works out the price in USD cents from the stored exchange rate', async () => {
    const price: ListingWrite['price'] = {
      currency: 'IQD',
      official: 300_000_000,
      ours: 294_000_000,
      terms: { kind: 'cash' },
    };
    const created = await useCases.createListing(as(AGENT), houseIn(uniqueWord(), { price }));
    expect(created.priceUsdCents).toBe(19_600_000);
  });

  it('saves over the version it read only', async () => {
    const created = await useCases.createListing(as(AGENT), houseIn(uniqueWord()));
    const listing = houseIn(`${uniqueWord()} saved`);
    const saved = await useCases.updateListing(as(AGENT), { id: created.id, version: 1, listing });
    expect(saved.version).toBe(2);
    await expect(
      useCases.updateListing(as(AGENT), { id: created.id, version: 1, listing: houseIn('late') }),
    ).rejects.toBeInstanceOf(VersionConflictError);
    expect(await versionOf(created.id)).toBe(2);
  });

  it('undoes the save when its audit entry fails', async () => {
    const created = await useCases.createListing(as(AGENT), houseIn(uniqueWord()));
    const audit = { ...writes.audit, recordStaffWrite: failing };
    const update = createUpdateListing({ ...writes, audit });
    const listing = houseIn('never saved');
    await expect(update(as(AGENT), { id: created.id, version: 1, listing })).rejects.toThrow(
      'down',
    );
    const [row] = await db.select().from(listings).where(eq(listings.id, created.id));
    expect(row?.version).toBe(1);
    expect(row?.titleI18n).toEqual(created.title);
  });

  it('undoes a price change when its history fails', async () => {
    const created = await useCases.createListing(as(AGENT), houseIn(uniqueWord()));
    const setPrices = createSetListingPrices({
      ...writes,
      priceHistory: { ...writes.priceHistory, append: failing },
    });
    const price = { ...created.price, ours: created.price.ours - 100_000 };
    await expect(setPrices(as(AGENT), { id: created.id, version: 1, price })).rejects.toThrow();
    const [row] = await db.select().from(listings).where(eq(listings.id, created.id));
    expect(row?.ourPrice).toBe(created.price.ours);
    const audit = await db.select().from(auditLog).where(eq(auditLog.entityId, created.id));
    expect(audit.map(({ action }) => action)).toEqual(['listing.create']);
  });

  it('leaves no house, price row or audit entry when a new house fails at the end', async () => {
    const word = uniqueWord();
    const context = { ...as(AGENT), requestId: `request-${word}` };
    // The entry is written, then the step fails: everything before it must be undone too.
    const create = createCreateListing({
      ...writes,
      audit: {
        ...writes.audit,
        recordStaffWrite: async (...args) => {
          await writes.audit.recordStaffWrite(...args);
          throw new Error('down');
        },
      },
    });
    const pricesBefore = await db.$count(listingPrices);
    await expect(create(context, houseIn(word))).rejects.toThrow('down');
    const page = await useCases.listListings(as(AGENT), { q: word }, { after: null, limit: 10 });
    expect(page.items).toEqual([]);
    expect(await db.$count(listingPrices)).toBe(pricesBefore);
    expect(await db.$count(auditLog, eq(auditLog.requestId, context.requestId))).toBe(0);
  });

  it('keeps each price change on the basis it was made in, newest first', async () => {
    const created = await useCases.createListing(as(AGENT), houseIn(uniqueWord()));
    const lower = { ...created.price, ours: created.price.ours - 100_000 };
    await useCases.setListingPrices(as(AGENT), { id: created.id, version: 1, price: lower });
    const lowest = { ...lower, ours: lower.ours - 100_000 };
    await useCases.setListingPrices(as(AGENT), { id: created.id, version: 2, price: lowest });
    const first = await useCases.listPriceHistory(as(AGENT), created.id, { after: null, limit: 1 });
    expect(first.items.map(({ newValue }) => newValue)).toEqual([lowest.ours]);
    expect(first.next).not.toBeNull();
    const rest = await useCases.listPriceHistory(as(AGENT), created.id, {
      after: first.next,
      limit: 10,
    });
    expect(rest.items.map(({ field, newValue }) => [field, newValue])).toEqual([
      ['ours', lower.ours],
      expect.any(Array),
      expect.any(Array),
    ]);
    expect(rest.items.every(({ deal, currency }) => deal === 'sale' && currency === 'USD')).toBe(
      true,
    );
    expect(rest.next).toBeNull();
  });
});
