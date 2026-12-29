import type { StaffSettings, UpdateSettingsRequest } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import type { StaffApi } from '../port.ts';
import { expectFailure } from './expect-error.ts';

export type SettingsApi = Pick<StaffApi, 'getSettings' | 'updateSettings' | 'listAreas'>;

/** Each test gets settings of its own (one set per database), signed in as an owner. */
export type SettingsContractSetup = () => Promise<SettingsApi>;

const writeOf = (settings: StaffSettings): UpdateSettingsRequest => ({
  contact: settings.contact,
  minSupportedVersion: settings.minSupportedVersion,
  usdToIqd: settings.usdToIqd,
  featureFlags: settings.featureFlags,
  cityIds: settings.cityIds,
  version: settings.version,
});

const savesWithTheVersionRead = async (setup: SettingsContractSetup) => {
  const api = await setup();
  const before = await api.getSettings();
  const flags = { ...before.featureFlags, contractCheck: true };
  const saved = await api.updateSettings({ ...writeOf(before), featureFlags: flags });
  expect(saved.featureFlags).toMatchObject({ contractCheck: true });
  expect(saved.version).toBe(before.version + 1);
  expect(await api.getSettings()).toEqual(saved);
  await expectFailure(api.updateSettings(writeOf(before)), 'VERSION_CONFLICT');
};

const keepsTheVersionWhenNothingChanged = async (setup: SettingsContractSetup) => {
  const api = await setup();
  const before = await api.getSettings();
  expect((await api.updateSettings(writeOf(before))).version).toBe(before.version);
};

const offersOnlyReadyCities = async (setup: SettingsContractSetup) => {
  const api = await setup();
  const before = await api.getSettings();
  const governorate = (await api.listAreas({})).find(({ kind }) => kind === 'governorate');
  if (governorate === undefined) throw new Error('The setup has no governorate');
  const request = { ...writeOf(before), cityIds: [...before.cityIds, governorate.id] };
  const error = await expectFailure(api.updateSettings(request), 'VALIDATION_FAILED');
  expect(error.details).toMatchObject({ rule: 'city_not_ready' });
};

/** What every adapter of the staff settings calls must do, the same way the API does. */
export const describeStaffSettingsContract = (adapter: string, setup: SettingsContractSetup) => {
  describe(`${adapter}: staff settings contract`, () => {
    it('saves with the version read and refuses an older one', () =>
      savesWithTheVersionRead(setup));
    it('keeps the version when nothing changed', () => keepsTheVersionWhenNothingChanged(setup));
    it('offers only cities that are ready', () => offersOnlyReadyCities(setup));
  });
};
