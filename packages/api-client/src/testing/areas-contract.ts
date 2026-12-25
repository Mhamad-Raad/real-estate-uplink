import type { AreaWrite, StaffArea } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import type { StaffApi } from '../port.ts';
import { expectFailure } from './expect-error.ts';

export type AreasApi = Pick<
  StaffApi,
  'listAreas' | 'createArea' | 'updateArea' | 'setAreaArchived'
>;

/** Each test gets an API signed in as a member who may change areas, with a governorate in it. */
export type AreasContractSetup = () => Promise<AreasApi>;

const UNKNOWN_ID = '00000000-0000-7000-8000-00000000dead';

let made = 0;
const cityIn = (governorate: StaffArea): AreaWrite => {
  made += 1;
  return {
    parentId: governorate.id,
    kind: 'city',
    name: { ckb: `شاری تاقیکردنەوە ${String(made)}`, en: `Contract town ${String(made)}` },
    aliases: [],
    centroid: null,
    mapView: null,
  };
};

const governorateOf = async (api: AreasApi) => {
  const governorate = (await api.listAreas({})).find(({ kind }) => kind === 'governorate');
  if (governorate === undefined) throw new Error('The setup has no governorate');
  return governorate;
};

const addsAndListsACity = async (setup: AreasContractSetup) => {
  const api = await setup();
  const governorate = await governorateOf(api);
  const city = await api.createArea({ area: cityIn(governorate) });
  expect(city).toMatchObject({ kind: 'city', parentId: governorate.id, archivedAt: null });
  expect(city.version).toBe(1);
  expect((await api.listAreas({})).map(({ id }) => id)).toContain(city.id);
  expect((await api.listAreas({ cityId: city.id })).map(({ id }) => id)).toEqual([city.id]);
};

const savesWithTheVersionRead = async (setup: AreasContractSetup) => {
  const api = await setup();
  const city = await api.createArea({ area: cityIn(await governorateOf(api)) });
  const { id, version, archivedAt, updatedAt, ...write } = city;
  const area = { ...write, aliases: ['Contract'] };
  const saved = await api.updateArea(id, { version, area });
  expect(saved.aliases).toEqual(['Contract']);
  expect(saved.version).toBe(version + 1);
  expect([archivedAt, updatedAt.length > 0]).toEqual([null, true]);
  await expectFailure(api.updateArea(id, { version, area }), 'VERSION_CONFLICT');
  await expectFailure(api.updateArea(UNKNOWN_ID, { version, area }), 'NOT_FOUND');
};

const refusesBrokenRules = async (setup: AreasContractSetup) => {
  const api = await setup();
  const governorate = await governorateOf(api);
  const misplaced = { ...cityIn(governorate), kind: 'neighborhood' as const };
  const error = await expectFailure(api.createArea({ area: misplaced }), 'VALIDATION_FAILED');
  expect(error.details).toMatchObject({ rule: 'parent_kind' });
  const missing = { ...cityIn(governorate), parentId: UNKNOWN_ID };
  const gone = await expectFailure(api.createArea({ area: missing }), 'VALIDATION_FAILED');
  expect(gone.details).toMatchObject({ rule: 'parent_missing' });
  const tooLong = { ...cityIn(governorate), name: { ckb: 'ن'.repeat(81) } };
  await expectFailure(api.createArea({ area: tooLong }), 'VALIDATION_FAILED');
  await expectFailure(api.listAreas({ cityId: governorate.id }), 'NOT_FOUND');
};

const archivesAndBringsBack = async (setup: AreasContractSetup) => {
  const api = await setup();
  const city = await api.createArea({ area: cityIn(await governorateOf(api)) });
  const archived = await api.setAreaArchived(city.id, { version: city.version, archived: true });
  expect(archived.archivedAt).not.toBeNull();
  expect(archived.version).toBe(city.version + 1);
  const stale = api.setAreaArchived(city.id, { version: city.version, archived: false });
  await expectFailure(stale, 'VERSION_CONFLICT');
  const back = await api.setAreaArchived(city.id, { version: archived.version, archived: false });
  expect(back.archivedAt).toBeNull();
};

/** What every adapter of the staff area calls must do, the same way the API does. */
export const describeStaffAreasContract = (adapter: string, setup: AreasContractSetup) => {
  describe(`${adapter}: staff areas contract`, () => {
    it('adds a city and lists it, alone or with its city', () => addsAndListsACity(setup));
    it('saves with the version read and refuses an older one', () =>
      savesWithTheVersionRead(setup));
    it('refuses broken area rules with the rule named', () => refusesBrokenRules(setup));
    it('archives an area and brings it back', () => archivesAndBringsBack(setup));
  });
};
