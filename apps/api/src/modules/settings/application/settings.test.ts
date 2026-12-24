import { describe, expect, it } from 'vitest';
import { CITY_ID, settingsValues, staffAs } from '../../../../tests/support/area-fixtures.ts';
import { inMemoryUseCases } from '../../../../tests/support/in-memory-use-cases.ts';
import {
  ForbiddenError,
  NotFoundError,
  VersionConflictError,
} from '../../../shared/kernel/errors.ts';
import { SettingsMissingError, SettingsRuleError } from '../domain/settings-errors.ts';

const NOW = new Date('2026-12-22T10:00:00Z');
const admin = staffAs('admin', '00000000-0000-7000-8000-0000000000f2');

describe('reading the settings', () => {
  it.each(['owner', 'admin', 'agent', 'photographer', 'viewer'] as const)(
    'lets %s read them',
    async (role) => {
      const { useCases } = inMemoryUseCases();
      const settings = await useCases.settings.getStaffSettings(staffAs(role));
      expect(settings.values).toEqual(settingsValues());
    },
  );

  it('answers not found before the settings are set up', async () => {
    const { useCases, settings } = inMemoryUseCases();
    settings.stored = null;
    await expect(useCases.settings.getStaffSettings(staffAs('owner'))).rejects.toThrow(
      NotFoundError,
    );
  });
});

describe('saving the settings', () => {
  it('stamps the exchange rate with who changed it and when, and records it', async () => {
    const { useCases, log } = inMemoryUseCases();
    const next = { ...settingsValues(), usdToIqd: 1_480 };
    const saved = await useCases.settings.updateSettings(admin, next, 1);
    expect(saved.changes.usdToIqd).toEqual({
      version: 2,
      updatedAt: NOW,
      updatedBy: admin.actor.id,
    });
    expect(saved.changes.contact.version).toBe(1);
    expect(log.entries).toEqual([
      expect.objectContaining({
        action: 'settings.update',
        entity: 'settings',
        entityId: 'app',
        before: { usdToIqd: 1_500 },
        after: { usdToIqd: 1_480 },
      }),
    ]);
  });

  it('keeps the contact numbers out of the audit log', async () => {
    const { useCases, log } = inMemoryUseCases();
    const contact = { ...settingsValues().contact, phone: '+9647500000199' };
    await useCases.settings.updateSettings(admin, { ...settingsValues(), contact }, 1);
    expect(JSON.stringify(log.entries)).not.toContain('+9647500000199');
    expect(JSON.stringify(log.entries)).not.toContain('+9647500000100');
  });

  it('writes nothing when nothing changed', async () => {
    const { useCases, log } = inMemoryUseCases();
    const saved = await useCases.settings.updateSettings(admin, settingsValues(), 1);
    expect(saved.changes.usdToIqd.version).toBe(1);
    expect(log.entries).toEqual([]);
  });

  it('refuses an old version', async () => {
    const { useCases } = inMemoryUseCases();
    await useCases.settings.updateSettings(admin, { ...settingsValues(), usdToIqd: 1_480 }, 1);
    await expect(
      useCases.settings.updateSettings(admin, { ...settingsValues(), usdToIqd: 1_490 }, 1),
    ).rejects.toThrow(VersionConflictError);
  });

  it('undoes the save when a row moved on in between', async () => {
    const { useCases, settings } = inMemoryUseCases();
    const stored = settings.stored;
    if (stored === null) throw new Error('The fixture has settings.');
    const ahead = { ...stored.changes.usdToIqd, version: 2 };
    const raced = { ...stored, changes: { ...stored.changes, usdToIqd: ahead } };
    settings.staleRead = stored;
    settings.stored = raced;
    await expect(
      useCases.settings.updateSettings(admin, { ...settingsValues(), usdToIqd: 1_480 }, 1),
    ).rejects.toThrow(VersionConflictError);
    expect(settings.stored).toBe(raced);
  });

  it('offers only cities that are ready', async () => {
    const { useCases } = inMemoryUseCases();
    const cityIds = [CITY_ID, '00000000-0000-7000-8000-0000000000b2'];
    await expect(
      useCases.settings.updateSettings(admin, { ...settingsValues(), cityIds }, 1),
    ).rejects.toThrow(SettingsRuleError);
  });

  it.each(['agent', 'photographer', 'viewer'] as const)('is not for %s', async (role) => {
    const { useCases } = inMemoryUseCases();
    await expect(
      useCases.settings.updateSettings(staffAs(role), settingsValues(), 1),
    ).rejects.toThrow(ForbiddenError);
  });
});

describe('the app config', () => {
  it('holds the settings and the cities on offer', async () => {
    const { useCases } = inMemoryUseCases();
    const config = await useCases.settings.getAppConfig();
    expect(config.cities.map(({ id }) => id)).toEqual([CITY_ID]);
    expect(config.settings.values.usdToIqd).toBe(1_500);
  });

  it('is not ready without settings or a city to offer', async () => {
    const empty = inMemoryUseCases();
    empty.settings.stored = null;
    await expect(empty.useCases.settings.getAppConfig()).rejects.toThrow(SettingsMissingError);
    const noCity = inMemoryUseCases();
    const stored = noCity.settings.stored;
    if (stored === null) throw new Error('The fixture has settings.');
    noCity.settings.stored = {
      ...stored,
      values: { ...stored.values, cityIds: ['00000000-0000-7000-8000-0000000000b2'] },
    };
    await expect(noCity.useCases.settings.getAppConfig()).rejects.toThrow(SettingsMissingError);
  });
});
