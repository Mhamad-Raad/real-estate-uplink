import type { ListingWrite } from '@uplink/contracts';
import { listingPrices, listings } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { AGENT } from '../support/route-database.ts';

const database = await listingDatabase('listing_terms');
const { db, useCases } = database;
afterAll(database.close);

const RENT: ListingWrite['price'] = {
  currency: 'USD',
  official: 90_000,
  ours: 85_000,
  terms: { kind: 'rent', period: 'monthly', deposit: 170_000 },
};
const PLAN: ListingWrite['price'] = {
  currency: 'USD',
  official: 15_000_000,
  ours: 14_500_000,
  terms: { kind: 'installments', downPayment: 4_000_000, monthlyPayment: 200_000, months: 60 },
};

const create = (price: ListingWrite['price']) =>
  useCases.createListing(as(AGENT), houseIn(uniqueWord(), { price }));

const termsRow = async (id: string) => {
  const [row] = await db
    .select({
      deal: listings.deal,
      payment: listings.payment,
      downPayment: listings.downPayment,
      monthlyPayment: listings.monthlyPayment,
      installmentMonths: listings.installmentMonths,
      rentPeriod: listings.rentPeriod,
      deposit: listings.deposit,
    })
    .from(listings)
    .where(eq(listings.id, id));
  return row;
};

const NO_TERMS = {
  downPayment: null,
  monthlyPayment: null,
  installmentMonths: null,
  rentPeriod: null,
  deposit: null,
};
const RENT_ROW = { ...NO_TERMS, deal: 'rent', payment: null, rentPeriod: 'monthly' };

describe('price terms in Postgres', () => {
  it('keeps a rent with its deposit', async () => {
    const created = await create(RENT);
    expect(await termsRow(created.id)).toEqual({ ...RENT_ROW, deposit: 170_000 });
    const { listing } = await useCases.getListing(as(AGENT), created.id);
    expect(listing).toEqual(created);
    expect(listing.price).toEqual(RENT);
  });

  it('keeps an installment plan', async () => {
    const created = await create(PLAN);
    expect(await termsRow(created.id)).toEqual({
      ...NO_TERMS,
      deal: 'sale',
      payment: 'installments',
      downPayment: 4_000_000,
      monthlyPayment: 200_000,
      installmentMonths: 60,
    });
    const { listing } = await useCases.getListing(as(AGENT), created.id);
    expect(listing).toEqual(created);
    expect(listing.price).toEqual(PLAN);
  });

  it('moves from sale to rent: clears the plan, and keeps each price on its own basis', async () => {
    const { id } = await create(PLAN);
    await db.delete(listingPrices).where(eq(listingPrices.listingId, id));
    await useCases.setListingPrices(as(AGENT), { id, version: 1, price: RENT });
    expect(await termsRow(id)).toEqual({ ...RENT_ROW, deposit: 170_000 });
    const { items } = await useCases.listPriceHistory(as(AGENT), id, { after: null, limit: 50 });
    const rowsOf = (deal: 'sale' | 'rent') =>
      items
        .filter((item) => item.deal === deal)
        .map(({ field, oldValue, newValue, rentPeriod }) => [field, oldValue, newValue, rentPeriod])
        .sort(([a], [b]) => String(a).localeCompare(String(b)));
    expect(rowsOf('sale')).toEqual([
      ['downPayment', 4_000_000, null, null],
      ['monthlyPayment', 200_000, null, null],
      ['months', 60, null, null],
      ['official', 15_000_000, null, null],
      ['ours', 14_500_000, null, null],
    ]);
    expect(rowsOf('rent')).toEqual([
      ['deposit', null, 170_000, 'monthly'],
      ['official', null, 90_000, 'monthly'],
      ['ours', null, 85_000, 'monthly'],
    ]);
  });
});
