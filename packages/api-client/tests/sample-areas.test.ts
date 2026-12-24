import { submissionPlaceRuleCodes, type StaffArea } from '@uplink/contracts';
import { sampleAreaId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { isUplinkApiError } from '../src/index.ts';
import { createSampleApi } from '../src/sample/index.ts';

const fresh = () => createSampleApi({ now: () => SAMPLE_EPOCH });

const errorOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 'resolved';
  } catch (error) {
    return isUplinkApiError(error) ? `${error.code}: ${error.message}` : 'other';
  }
};

const ruleOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 'resolved';
  } catch (error) {
    return isUplinkApiError(error) && error.code === 'VALIDATION_FAILED'
      ? error.details?.rule
      : 'other';
  }
};

const writeOfArea = ({ parentId, kind, name, aliases, centroid, mapView }: StaffArea) => ({
  parentId,
  kind,
  name,
  aliases,
  centroid,
  mapView,
});

const erbilAreas = async (api: ReturnType<typeof fresh>) => {
  const areas = await api.staff.listAreas({ cityId: sampleAreaId('erbil') });
  const erbil = areas.find(({ id }) => id === sampleAreaId('erbil'));
  if (!erbil) throw new Error('The samples have Erbil.');
  return { areas, erbil };
};

describe('sample area rules', () => {
  it('keeps an area with areas inside in its parent, but moves an unused one', async () => {
    const api = fresh();
    const { erbil } = await erbilAreas(api);
    const region = await api.staff.saveArea(null, {
      area: { ...writeOfArea(erbil), kind: 'governorate', parentId: null, mapView: null },
    });
    const moveErbil = api.staff.saveArea(erbil.id, {
      version: erbil.version,
      area: { ...writeOfArea(erbil), parentId: region.id },
    });
    expect(await errorOf(moveErbil)).toBe('VALIDATION_FAILED: An area in use keeps its parent.');
    const town = await api.staff.saveArea(null, {
      area: { ...writeOfArea(erbil), name: { ckb: 'شارۆچکە' }, parentId: region.id },
    });
    const unused = await api.staff.saveArea(null, {
      area: { ...writeOfArea(erbil), kind: 'neighborhood', parentId: erbil.id, mapView: null },
    });
    const moved = await api.staff.saveArea(unused.id, {
      version: unused.version,
      area: { ...writeOfArea(unused), parentId: town.id },
    });
    expect(moved.parentId).toBe(town.id);
  });

  it('refuses a parent that is not there', async () => {
    const api = fresh();
    const { erbil } = await erbilAreas(api);
    const missing = api.staff.saveArea(null, {
      area: {
        ...writeOfArea(erbil),
        kind: 'neighborhood',
        parentId: '00000000-0000-7000-8000-00000000dead',
        mapView: null,
      },
    });
    expect(await errorOf(missing)).toBe('VALIDATION_FAILED: The parent area is not there.');
  });

  it('lists public areas only for a city on offer', async () => {
    const api = fresh();
    const { erbil } = await erbilAreas(api);
    const town = await api.staff.saveArea(null, {
      area: { ...writeOfArea(erbil), name: { ckb: 'شارۆچکە' } },
    });
    expect(await errorOf(api.public.listAreas(town.id))).toBe('NOT_FOUND: The city was not found.');
    expect((await api.public.listAreas(erbil.id)).length).toBeGreaterThan(0);
  });

  it('takes an owner submission only in an active area of a city on offer', async () => {
    const api = fresh();
    const { erbil } = await erbilAreas(api);
    const town = await api.staff.saveArea(null, {
      area: { ...writeOfArea(erbil), name: { ckb: 'شارۆچکە' } },
    });
    const ankawa = sampleAreaId('ankawa');
    await api.staff.setAreaArchived(ankawa, { version: 1, archived: true });
    const submit = (areaId: string, key: string) =>
      api.public.createSubmission(
        {
          ownerName: 'Dara',
          ownerPhone: '+9647500000998',
          areaId,
          propertyType: 'house',
          deal: 'sale',
          askingPrice: { amount: 20_000_000, currency: 'USD' },
          locale: 'ckb',
          consent: true,
        },
        { idempotencyKey: `key-000000000000000${key}` },
      );
    expect(await errorOf(submit(town.id, '1'))).toBe(
      'VALIDATION_FAILED: That city is not on offer.',
    );
    expect(await errorOf(submit(ankawa, '2'))).toBe('VALIDATION_FAILED: That area is archived.');
    expect((await submit(erbil.id, '3')).reference).toMatch(/^SUB-/);
  });

  it('names each place refusal with a rule the app knows', async () => {
    const api = fresh();
    const { erbil } = await erbilAreas(api);
    const town = await api.staff.saveArea(null, {
      area: { ...writeOfArea(erbil), name: { ckb: 'شارۆچکە' } },
    });
    const region = await api.staff.saveArea(null, {
      area: { ...writeOfArea(erbil), kind: 'governorate', parentId: null, mapView: null },
    });
    const ankawa = sampleAreaId('ankawa');
    await api.staff.setAreaArchived(ankawa, { version: 1, archived: true });
    const submit = (areaId: string, key: string) =>
      api.public.createSubmission(
        {
          ownerName: 'Dara',
          ownerPhone: '+9647500000998',
          areaId,
          propertyType: 'house',
          deal: 'sale',
          askingPrice: { amount: 20_000_000, currency: 'USD' },
          locale: 'ckb',
          consent: true,
        },
        { idempotencyKey: `key-00000000000000${key}` },
      );
    const rules = [
      await ruleOf(submit(sampleAreaId('nowhere'), '11')),
      await ruleOf(submit(ankawa, '12')),
      await ruleOf(submit(region.id, '13')),
      await ruleOf(submit(town.id, '14')),
    ];
    expect(rules).toEqual([
      'area_missing',
      'area_archived',
      'area_not_in_city',
      'city_not_offered',
    ]);
    expect([...submissionPlaceRuleCodes].sort()).toEqual([...rules].sort());
  });
});
