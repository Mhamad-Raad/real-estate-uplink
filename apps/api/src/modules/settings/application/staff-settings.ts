import type { Clock } from '../../../shared/kernel/clock.ts';
import { NotFoundError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import { ensureCan } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import {
  applyUpdate,
  ensureCitiesReady,
  planUpdate,
  type Settings,
  type SettingsGroup,
  type SettingsValues,
} from '../domain/settings.ts';
import type { CityDirectory, SettingsRepository } from './ports.ts';

/** The audit log has one record for the settings, under this id. */
export const SETTINGS_ENTITY_ID = 'app';

export const createGetStaffSettings =
  (settings: SettingsRepository) =>
  async (context: StaffContext): Promise<Settings> => {
    ensureCan(context.actor, 'referenceData.view');
    const found = await settings.load({ lock: false });
    if (found === null) throw new NotFoundError('settings');
    return found;
  };

export type UpdateSettingsDependencies = {
  readonly settings: SettingsRepository;
  readonly cities: CityDirectory;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
  readonly clock: Clock;
};

const pick = (values: SettingsValues, groups: readonly SettingsGroup[]) =>
  Object.fromEntries(groups.map((group) => [group, values[group]]));

/**
 * Saves the Settings screen. Only the groups that changed are written and audited, so the
 * exchange rate keeps the time and author of its own last change.
 */
export const createUpdateSettings =
  ({ settings, cities, audit, transactions, clock }: UpdateSettingsDependencies) =>
  async (context: StaffContext, next: SettingsValues, version: number): Promise<Settings> => {
    ensureCan(context.actor, 'setting.manage');
    return transactions.run(async () => {
      const current = await settings.load({ lock: true });
      if (current === null) throw new NotFoundError('settings');
      const update = planUpdate(current, next, version);
      if (update.changed.length === 0) return current;
      if (update.changed.includes('cityIds')) {
        const ready = await cities.readyCities(next.cityIds);
        ensureCitiesReady(next.cityIds, new Set(ready.map(({ id }) => id)));
      }
      const saved = applyUpdate(current, next, update, { at: clock.now(), by: context.actor.id });
      const written = await settings.save(
        next,
        update.changed.map((group) => ({ group, ...saved.changes[group] })),
      );
      if (!written) throw new VersionConflictError('settings');
      await audit.recordStaffWrite(context, {
        action: 'settings.update',
        entity: 'settings',
        entityId: SETTINGS_ENTITY_ID,
        before: pick(current.values, update.changed),
        after: pick(next, update.changed),
      });
      return saved;
    });
  };
