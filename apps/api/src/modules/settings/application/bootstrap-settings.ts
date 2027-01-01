import type { Clock } from '../../../shared/kernel/clock.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { SettingsExistError, SettingsIncompleteError } from '../domain/settings-errors.ts';
import { ensureCitiesReady, type SettingsValues } from '../domain/settings.ts';
import type { CityDirectory, SettingsRepository } from './ports.ts';
import { SETTINGS_ENTITY_ID } from './staff-settings.ts';

export type BootstrapSettingsDependencies = {
  readonly settings: SettingsRepository;
  readonly cities: CityDirectory;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
  readonly clock: Clock;
};

/**
 * Writes the settings of a new database, once, from the server: the Settings screen only writes
 * over settings that exist. It never changes a setting that is there, whoever wrote it. The
 * cities are held while it writes, so none is archived meanwhile.
 */
export const createBootstrapSettings =
  ({ settings, cities, audit, transactions, clock }: BootstrapSettingsDependencies) =>
  async (values: SettingsValues): Promise<void> =>
    transactions.run(async () => {
      const stamp = { version: 1, updatedAt: clock.now(), updatedBy: null };
      const creation = await settings.create(values, stamp);
      if (creation === 'complete') throw new SettingsExistError();
      if (creation === 'incomplete') throw new SettingsIncompleteError();
      const ready = await cities.readyCities(values.cityIds, { lock: true });
      ensureCitiesReady(values.cityIds, new Set(ready.map(({ id }) => id)));
      await audit.recordSystemWrite({
        action: 'settings.create',
        entity: 'settings',
        entityId: SETTINGS_ENTITY_ID,
        before: null,
        after: { ...values },
      });
    });
