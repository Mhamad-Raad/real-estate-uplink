import type { StaffListingQuery } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { isFiltered, readTableQuery, searchText, writeTableQuery } from './table-query';

const CITY = '6f1c2a7e-3b4d-4e5f-8a9b-0c1d2e3f4a5b';
const read = (search: string) => readTableQuery(new URLSearchParams(search));

describe('the houses table query in the URL', () => {
  it('reads every filter, the text and the sort', () => {
    expect(
      read(`status=published&deal=rent&type=farm&city=${CITY}&q=+garden+&sort=price_asc`),
    ).toEqual({
      status: 'published',
      deal: 'rent',
      propertyType: 'farm',
      cityId: CITY,
      q: 'garden',
      sort: { by: 'price', order: 'asc' },
    });
  });

  it('leaves out values it does not know, instead of trusting them', () => {
    expect(read('status=gone&deal=swap&type=castle&city=1&area=x&sort=price_up&q=%20')).toEqual({});
    expect(read(`q=${'a'.repeat(101)}`)).toEqual({});
    expect(read(`area=${CITY}`)).toEqual({});
    expect(read('q=%E2%80%AEevil')).toEqual({});
  });

  it('writes the same query back, without the default sort', () => {
    const query: StaffListingQuery = {
      status: 'draft',
      cityId: CITY,
      q: 'UPL',
      sort: { by: 'code', order: 'desc' },
    };
    const params = writeTableQuery(read(writeTableQuery(query).toString()));
    expect(params.toString()).toBe(`status=draft&city=${CITY}&q=UPL&sort=code_desc`);
    expect(writeTableQuery({ sort: { by: 'updated', order: 'desc' } }).toString()).toBe('');
  });

  it('knows when only some houses are shown', () => {
    expect(isFiltered({})).toBe(false);
    expect(isFiltered({ sort: { by: 'price', order: 'asc' } })).toBe(false);
    expect(isFiltered({ deal: 'sale' })).toBe(true);
  });

  it('trims search text and refuses blank text', () => {
    expect(searchText('  bakhtiari ')).toBe('bakhtiari');
    expect(searchText('   ')).toBeUndefined();
  });
});
