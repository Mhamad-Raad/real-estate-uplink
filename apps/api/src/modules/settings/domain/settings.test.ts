import { describe, expect, it } from 'vitest';
import {
  CITY_ID,
  settingsValues,
  STAFF_ID,
  storedSettings,
} from '../../../../tests/support/area-fixtures.ts';
import { VersionConflictError } from '../../../shared/kernel/errors.ts';
import { SettingsRuleError } from './settings-errors.ts';
import {
  applyUpdate,
  ensureCitiesReady,
  lastChange,
  planUpdate,
  settingsVersion,
} from './settings.ts';

const LATER = new Date('2026-12-22T10:00:00Z');
const OTHER_CITY = '00000000-0000-7000-8000-0000000000b2';

describe('settings versions', () => {
  it('is the newest version of any group', () => {
    const settings = storedSettings();
    const changes = { ...settings.changes, usdToIqd: { ...settings.changes.usdToIqd, version: 4 } };
    expect(settingsVersion({ ...settings, changes })).toBe(4);
  });

  it('reports the newest change of any group', () => {
    const settings = storedSettings();
    const rate = { version: 2, updatedAt: LATER, updatedBy: null };
    expect(lastChange({ ...settings, changes: { ...settings.changes, usdToIqd: rate } })).toBe(
      rate,
    );
  });
});

describe('planUpdate', () => {
  it('finds only the groups that change', () => {
    const next = { ...settingsValues(), usdToIqd: 1_480 };
    expect(planUpdate(storedSettings(), next, 1)).toEqual({ changed: ['usdToIqd'], version: 2 });
  });

  it('does not count a new key order as a change', () => {
    const { contact } = settingsValues();
    const reordered = { email: contact.email, whatsapp: contact.whatsapp, phone: contact.phone };
    const next = { ...settingsValues(), contact: reordered };
    expect(planUpdate(storedSettings(), next, 1).changed).toEqual([]);
  });

  it('counts a new order of the cities as a change', () => {
    const settings = storedSettings();
    const two = { ...settings, values: { ...settings.values, cityIds: [CITY_ID, OTHER_CITY] } };
    const next = { ...settingsValues(), cityIds: [OTHER_CITY, CITY_ID] };
    expect(planUpdate(two, next, 1).changed).toEqual(['cityIds']);
  });

  it('refuses a version that is not the current one', () => {
    expect(() => planUpdate(storedSettings(), settingsValues(), 2)).toThrow(VersionConflictError);
  });
});

describe('applyUpdate', () => {
  it('stamps the changed groups only, with who and when', () => {
    const next = { ...settingsValues(), usdToIqd: 1_480 };
    const saved = applyUpdate(
      storedSettings(),
      next,
      { changed: ['usdToIqd'], version: 2 },
      { at: LATER, by: 'staff-2' },
    );
    expect(saved.values).toEqual(next);
    expect(saved.changes.usdToIqd).toEqual({ version: 2, updatedAt: LATER, updatedBy: 'staff-2' });
    expect(saved.changes.contact).toEqual(storedSettings().changes.contact);
    expect(saved.changes.contact.updatedBy).toBe(STAFF_ID);
  });
});

describe('ensureCitiesReady', () => {
  it('offers only cities that are ready', () => {
    expect(() => {
      ensureCitiesReady([CITY_ID], new Set([CITY_ID]));
    }).not.toThrow();
    expect(() => {
      ensureCitiesReady([CITY_ID, OTHER_CITY], new Set([CITY_ID]));
    }).toThrow(SettingsRuleError);
  });
});
