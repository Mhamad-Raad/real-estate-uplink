import { listingWriteSchema, type StaffListing } from '@uplink/contracts';
import { createSamples } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { writeOf } from '../form/listing-write';
import type { FormSlice } from '../form/use-listing-form';
import { type DetailsValues, detailsSlice } from './details-values';
import { locationSlice } from './location-values';
import { type PricesValues, pricesSlice } from './prices-values';
import { translationsSlice } from './translations-values';

const { listings } = createSamples();

/** Values a form starts with, made whole: the defaults hold every field. */
const valuesOf = <Values extends object>(slice: FormSlice<Values>, listing: StaffListing) =>
  slice.toValues(listing) as Values;

const firstOf = (match: (listing: StaffListing) => boolean) => {
  const listing = listings.find(match);
  if (!listing) throw new Error('No sample house fits.');
  return listing;
};

describe('editor tab forms', () => {
  it.each([
    ['details', detailsSlice],
    ['prices', pricesSlice],
    ['location', locationSlice],
    ['translations', translationsSlice],
  ] as const)('%s gives back every sample house unchanged', (_name, slice) => {
    for (const listing of listings) {
      const write = (slice as FormSlice<object>).toWrite(
        valuesOf(slice as FormSlice<object>, listing),
        writeOf(listing),
      );
      expect(listingWriteSchema.parse(write)).toEqual(writeOf(listing));
    }
  });

  it('turns typed prices into the smallest unit and checks the price rules', () => {
    const listing = firstOf(({ price }) => price.currency === 'USD');
    const values = valuesOf(pricesSlice, listing);
    const price = (change: Partial<PricesValues['price']>) =>
      pricesSlice.toWrite({ price: { ...values.price, ...change } }, writeOf(listing)).price;
    expect(price({ ours: '1000', official: '1200' })).toMatchObject({
      ours: 100_000,
      official: 120_000,
    });
    const tooHigh = listingWriteSchema.safeParse({
      ...writeOf(listing),
      price: price({ ours: '2000', official: '1000' }),
    });
    expect(tooHigh.error?.issues.map(({ path }) => path.join('.'))).toEqual(['price.ours']);
  });

  it('drops the facts a new type does not have', () => {
    const apartment = firstOf(({ facts }) => facts.floorNumber !== undefined);
    const values: DetailsValues = { ...valuesOf(detailsSlice, apartment), propertyType: 'house' };
    const { facts } = detailsSlice.toWrite(values, writeOf(apartment));
    expect(facts.floorNumber).toBeUndefined();
  });

  it('keeps Arabic and English optional, and needs Kurdish for any address', () => {
    const listing = listings[0];
    if (!listing) throw new Error('No sample house.');
    const values = valuesOf(translationsSlice, listing);
    const write = translationsSlice.toWrite(
      {
        ...values,
        title: { ...values.title, ar: '  ', en: '' },
        address: { ckb: '', ar: 'شارع', en: '' },
      },
      writeOf(listing),
    );
    expect(write.title).toEqual({ ckb: values.title.ckb });
    const result = listingWriteSchema.safeParse(write);
    expect(result.error?.issues.map(({ path }) => path.join('.'))).toEqual(['address.ckb']);
  });
});
