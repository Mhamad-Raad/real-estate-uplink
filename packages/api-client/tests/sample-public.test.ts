import {
  appConfigSchema,
  homeSchema,
  listingCardSchema,
  listingDetailSchema,
  mapPinSchema,
  tourSchema,
} from '@uplink/contracts';
import { sampleAreaId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { isUplinkApiError } from '../src/index.ts';
import { createSampleApi } from '../src/sample/index.ts';

const slemani = sampleAreaId('slemani');
const erbil = sampleAreaId('erbil');
const fresh = () => createSampleApi({ now: () => SAMPLE_EPOCH });

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 'resolved';
  } catch (error) {
    return isUplinkApiError(error) ? error.code : 'other';
  }
};

describe('sample public API', () => {
  it('answers the app config', async () => {
    const config = await fresh().public.getAppConfig();
    expect(appConfigSchema.parse(config).cities.map(({ id }) => id)).toEqual([slemani, erbil]);
  });

  it('fills the home sections of one city with public cards', async () => {
    const home = homeSchema.parse(await fresh().public.getHome(slemani));
    expect(home.sections.map(({ type }) => type)).toEqual([
      'featured',
      'hot',
      'saved_filter',
      'latest',
    ]);
    const featured = home.sections[0]?.items.map(({ code }) => code);
    expect(featured).toEqual(['UPL-0001', 'UPL-0004', 'UPL-0007']);
    const cities = new Set(
      home.sections.flatMap(({ items }) => items.map(({ area }) => area.cityId)),
    );
    expect(cities).toEqual(new Set([slemani]));
  });

  it('refuses an unknown city', async () => {
    expect(await codeOf(fresh().public.getHome(sampleAreaId('nowhere')))).toBe('NOT_FOUND');
  });

  it('pages through search results with a cursor', async () => {
    const api = fresh();
    const first = await api.public.searchListings({ cityId: erbil }, { limit: 5 });
    expect(first.items).toHaveLength(5);
    expect(first.nextCursor).not.toBeNull();
    const second = await api.public.searchListings(
      { cityId: erbil },
      { limit: 5, ...(first.nextCursor !== null && { cursor: first.nextCursor }) },
    );
    expect(second.nextCursor).toBeNull();
    const codes = [...first.items, ...second.items].map(
      (card) => listingCardSchema.parse(card).code,
    );
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).not.toContain('UPL-0019');
  });

  it('finds Kurdish text whatever letters were typed', async () => {
    // ي and ك instead of ی and ک, and no ئ at the start.
    const page = await fresh().public.searchListings({ cityId: slemani, q: 'اشتي' }, {});
    expect(page.items.map(({ code }) => code)).toContain('UPL-0004');
  });

  it('refuses filters that do not go together', async () => {
    const filters = { cityId: slemani, deal: 'rent', payment: 'installments' } as const;
    expect(await codeOf(fresh().public.searchListings(filters, {}))).toBe('VALIDATION_FAILED');
  });

  it('gives map pins with hidden places snapped', async () => {
    const pins = await fresh().public.listMapPins({ cityId: slemani });
    const farm = pins.find(({ code }) => code === 'UPL-0005');
    expect(mapPinSchema.parse(farm).precision).toBe('approximate');
  });

  it('shows a house page, and nothing for a draft', async () => {
    const api = fresh();
    expect(listingDetailSchema.parse(await api.public.getListing('UPL-0001')).photos).toHaveLength(
      6,
    );
    expect(await codeOf(api.public.getListing('UPL-0010'))).toBe('NOT_FOUND');
    expect(await codeOf(api.public.getListing('not a code'))).toBe('VALIDATION_FAILED');
  });

  it('gives the tour in the asked language', async () => {
    const tour = tourSchema.parse(await fresh().public.getTour('UPL-0001', 'ar'));
    expect(tour.scenes.map(({ name }) => name)).toEqual([
      'الصالة',
      'المطبخ',
      'غرفة النوم',
      'الحديقة',
    ]);
    expect(await codeOf(fresh().public.getTour('UPL-0003', 'en'))).toBe('NOT_FOUND');
  });

  it('suggests similar houses in the same city and deal', async () => {
    const similar = await fresh().public.listSimilar('UPL-0001');
    expect(similar.length).toBeGreaterThan(0);
    expect(
      similar.every(({ price, area }) => price.terms.kind === 'cash' && area.cityId === slemani),
    ).toBe(true);
    expect(similar.map(({ code }) => code)).not.toContain('UPL-0001');
  });

  it('lists a city with its neighbourhoods', async () => {
    const areas = await fresh().public.listAreas(erbil);
    expect(areas.map(({ name }) => name.en)).toContain('Ankawa');
    expect(areas.every((area) => !('aliases' in area))).toBe(true);
  });
});

describe('sample public writes', () => {
  const callback = {
    channel: 'callback',
    listingCode: 'UPL-0001',
    locale: 'ckb',
    name: 'Dara',
    phone: '+9647500000999',
    preferredTime: 'evening',
  } as const;

  it('stores a call-back once per key', async () => {
    const api = fresh();
    const before = (await api.staff.listLeads({}, {})).items.length;
    await api.public.createLead(callback, { idempotencyKey: 'key-0000000000000001' });
    await api.public.createLead(callback, { idempotencyKey: 'key-0000000000000001' });
    const leads = await api.staff.listLeads({}, { limit: 50 });
    expect(leads.items.length).toBe(before + 1);
    expect(leads.items[0]).toMatchObject({ channel: 'callback', name: 'Dara', status: 'new' });
  });

  it('refuses a lead on a house customers cannot see', async () => {
    const lead = { channel: 'call', listingCode: 'UPL-0010', locale: 'en' } as const;
    expect(
      await codeOf(fresh().public.createLead(lead, { idempotencyKey: 'key-0000000000000002' })),
    ).toBe('NOT_FOUND');
  });

  it('gives each submission the next reference', async () => {
    const api = fresh();
    const request = {
      ownerName: 'Dara',
      ownerPhone: '+9647500000998',
      areaId: sampleAreaId('ankawa'),
      propertyType: 'house',
      deal: 'sale',
      askingPrice: { amount: 20_000_000, currency: 'USD' },
      locale: 'ckb',
      consent: true,
    } as const;
    const first = await api.public.createSubmission(request, {
      idempotencyKey: 'key-0000000000000003',
    });
    const again = await api.public.createSubmission(request, {
      idempotencyKey: 'key-0000000000000003',
    });
    const second = await api.public.createSubmission(request, {
      idempotencyKey: 'key-0000000000000004',
    });
    expect([first.reference, again.reference, second.reference]).toEqual([
      'SUB-0007',
      'SUB-0007',
      'SUB-0008',
    ]);
  });
});

describe('sample controls', () => {
  it('fails every call with the chosen code until cleared', async () => {
    const api = fresh();
    api.controls.setFailure('NETWORK');
    expect(await codeOf(api.public.getAppConfig())).toBe('NETWORK');
    api.controls.setFailure(null);
    expect(await codeOf(api.public.getAppConfig())).toBe('resolved');
  });

  it('waits for the latency and can be cancelled', async () => {
    const api = createSampleApi({ latencyMs: 50, now: () => SAMPLE_EPOCH });
    const started = Date.now();
    await api.public.getAppConfig();
    expect(Date.now() - started).toBeGreaterThanOrEqual(45);
    const controller = new AbortController();
    const call = api.public.getAppConfig({ signal: controller.signal });
    controller.abort();
    await expect(call).rejects.toThrow('cancelled');
  });
});
