import { describe, expect, it } from 'vitest';
import { offeredCity, settingsValues } from '../../../../tests/support/area-fixtures.ts';
import { InMemoryAuditLog } from '../../../../tests/support/in-memory-audit-log.ts';
import {
  cityDirectory,
  InMemorySettingsRepository,
} from '../../../../tests/support/in-memory-settings.ts';
import { inMemoryTransactions } from '../../../../tests/support/in-memory-transactions.ts';
import { createAuditTrail } from '../../audit/application/audit-trail.ts';
import {
  SettingsExistError,
  SettingsIncompleteError,
  SettingsRuleError,
} from '../domain/settings-errors.ts';
import { createBootstrapSettings } from './bootstrap-settings.ts';
import type { SettingsRepository } from './ports.ts';

const NOW = new Date('2026-12-30T10:00:00Z');
const clock = { now: () => NOW };

const setup = (create?: SettingsRepository['create']) => {
  const settings = new InMemorySettingsRepository(null);
  const log = new InMemoryAuditLog();
  const bootstrap = createBootstrapSettings({
    settings:
      create === undefined ? settings : { load: settings.load, save: settings.save, create },
    cities: cityDirectory([offeredCity()]),
    audit: createAuditTrail(log, clock),
    transactions: inMemoryTransactions().transactions,
    clock,
  });
  return { settings, log, bootstrap };
};

describe('the first settings', () => {
  it('are stamped with no author and audited without the contact numbers', async () => {
    const { settings, log, bootstrap } = setup();
    await bootstrap(settingsValues());
    expect(settings.stored?.values).toEqual(settingsValues());
    expect(settings.stored?.changes.usdToIqd).toEqual({
      version: 1,
      updatedAt: NOW,
      updatedBy: null,
    });
    expect(log.entries).toEqual([
      expect.objectContaining({ action: 'settings.create', actorId: null, before: null }),
    ]);
    expect(JSON.stringify(log.entries)).not.toContain(settingsValues().contact.phone);
  });

  it('never change settings that exist', async () => {
    const { settings, log, bootstrap } = setup();
    await bootstrap(settingsValues());
    const again = bootstrap({ ...settingsValues(), usdToIqd: 1_310 });
    await expect(again).rejects.toThrow(SettingsExistError);
    expect(settings.stored?.values.usdToIqd).toBe(1_500);
    expect(log.entries).toHaveLength(1);
  });

  it('say so when only some rows exist', async () => {
    const { log, bootstrap } = setup(() => Promise.resolve('incomplete'));
    await expect(bootstrap(settingsValues())).rejects.toThrow(SettingsIncompleteError);
    expect(log.entries).toEqual([]);
  });

  it('are refused with a city that is not ready', async () => {
    const { log, bootstrap } = setup();
    const cityIds = ['00000000-0000-7000-8000-0000000000b2'];
    await expect(bootstrap({ ...settingsValues(), cityIds })).rejects.toThrow(SettingsRuleError);
    expect(log.entries).toEqual([]);
  });
});
