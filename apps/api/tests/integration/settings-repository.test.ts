import { auditLog, settings } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import { createDrizzleAuditLog } from '../../src/modules/audit/infrastructure/drizzle-audit-log.ts';
import type { SettingsRepository } from '../../src/modules/settings/application/ports.ts';
import { createUpdateSettings } from '../../src/modules/settings/application/staff-settings.ts';
import { createAreasCityDirectory } from '../../src/modules/settings/infrastructure/areas-city-directory.ts';
import { createDrizzleSettingsRepository } from '../../src/modules/settings/infrastructure/drizzle-settings-repository.ts';
import { createDrizzleTransactions } from '../../src/shared/infrastructure/drizzle-transactions.ts';
import { VersionConflictError } from '../../src/shared/kernel/errors.ts';
import { AT, settingsValues } from '../support/area-fixtures.ts';
import { OWNER, routeDatabase } from '../support/route-database.ts';

const { db, close } = await routeDatabase('settings_repository');
afterAll(close);

const { transactions, executor } = createDrizzleTransactions(db);
const repository = createDrizzleSettingsRepository(executor);
const rows = () => db.select().from(settings).orderBy(settings.key);
const stamp = (version: number) => ({ version, updatedAt: new Date(), updatedBy: OWNER.id });

describe('the settings repository on PostgreSQL', () => {
  it('writes nothing over a row whose version is at or above the new one', async () => {
    const before = await rows();
    const values = { ...settingsValues(), usdToIqd: 1_999 };
    for (const version of [0, 1]) {
      expect(await repository.save(values, [{ group: 'usdToIqd', ...stamp(version) }])).toBe(false);
    }
    expect(await rows()).toEqual(before);
  });

  it('undoes every group and writes no audit when one group was saved meanwhile', async () => {
    const read = await repository.load({ lock: false });
    // A save made after this read: the exchange rate row moves past the version the read holds.
    await db.update(settings).set({ version: 5 }).where(eq(settings.key, 'exchangeRate'));
    const before = await rows();
    const staleRepository: SettingsRepository = {
      load: () => Promise.resolve(read),
      save: repository.save,
      create: repository.create,
    };
    const update = createUpdateSettings({
      settings: staleRepository,
      cities: createAreasCityDirectory(executor),
      audit: createAuditTrail(createDrizzleAuditLog(executor), { now: () => new Date() }),
      transactions,
      clock: { now: () => new Date() },
    });
    const next = {
      ...settingsValues(),
      contact: { ...settingsValues().contact, email: 'team.sample@example.com' },
      usdToIqd: 1_455,
    };
    await expect(
      update({ actor: OWNER, ip: '203.0.113.7', requestId: 'r-1' }, next, 1),
    ).rejects.toThrow(VersionConflictError);
    expect(await rows()).toEqual(before);
    expect(before.find(({ key }) => key === 'contact')?.updatedAt).toEqual(AT);
    expect(await db.select().from(auditLog)).toEqual([]);
  });
});
