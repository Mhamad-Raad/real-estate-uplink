import {
  appVersionSchema,
  contactSchema,
  featureFlagsSchema,
  platformSchema,
  usdToIqdSchema,
} from '@uplink/contracts';
import { parseOfferedCityIds, settings, SETTING_KEYS, type SettingKey } from '@uplink/db';
import { and, asc, eq, inArray, lt } from 'drizzle-orm';
import { z } from 'zod';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { SettingsRepository } from '../application/ports.ts';
import {
  type GroupChange,
  SETTINGS_GROUPS,
  type SettingsGroup,
  type SettingsValues,
} from '../domain/settings.ts';

/** How each group is stored: its row key and the shape of its value. */
const storedSchema = {
  contact: contactSchema,
  minSupportedVersion: z.record(platformSchema, appVersionSchema),
  exchangeRate: z.object({ usdToIqd: usdToIqdSchema }),
  featureFlags: featureFlagsSchema,
} satisfies Record<Exclude<SettingKey, 'cities'>, z.ZodType>;

const keyOf = (group: SettingsGroup): SettingKey => {
  switch (group) {
    case 'contact':
    case 'minSupportedVersion':
    case 'featureFlags':
      return group;
    case 'usdToIqd':
      return 'exchangeRate';
    case 'cityIds':
      return 'cities';
    default:
      return assertNever(group);
  }
};

const storedValue = (values: SettingsValues, group: SettingsGroup): unknown => {
  switch (group) {
    case 'usdToIqd':
      return { usdToIqd: values.usdToIqd };
    case 'contact':
    case 'minSupportedVersion':
    case 'featureFlags':
    case 'cityIds':
      return values[group];
    default:
      return assertNever(group);
  }
};

type Row = typeof settings.$inferSelect;

const changeOf = (row: Row): GroupChange => ({
  version: row.version,
  updatedAt: row.updatedAt,
  updatedBy: row.updatedBy,
});

/** A stored value that does not parse is a broken database, not a bad request: it fails loudly. */
const fromRows = (rows: readonly Row[]) => {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const row = (key: SettingKey) => {
    const found = byKey.get(key);
    if (found === undefined) throw new Error(`Setting ${key} is missing`);
    return found;
  };
  return {
    values: {
      contact: storedSchema.contact.parse(row('contact').value),
      minSupportedVersion: storedSchema.minSupportedVersion.parse(row('minSupportedVersion').value),
      usdToIqd: storedSchema.exchangeRate.parse(row('exchangeRate').value).usdToIqd,
      featureFlags: storedSchema.featureFlags.parse(row('featureFlags').value),
      cityIds: parseOfferedCityIds(row('cities').value),
    },
    changes: {
      contact: changeOf(row('contact')),
      minSupportedVersion: changeOf(row('minSupportedVersion')),
      usdToIqd: changeOf(row('exchangeRate')),
      featureFlags: changeOf(row('featureFlags')),
      cityIds: changeOf(row('cities')),
    },
  };
};

/** Settings in Postgres, one row per group (`SETTING_KEYS`). */
export const createDrizzleSettingsRepository = (executor: () => Executor): SettingsRepository => ({
  load: async ({ lock }) => {
    const query = executor()
      .select()
      .from(settings)
      .where(inArray(settings.key, [...SETTING_KEYS]))
      // Every save locks the rows in key order, so two saves cannot deadlock.
      .orderBy(asc(settings.key));
    const rows = lock ? await query.for('update') : await query;
    return rows.length < SETTING_KEYS.length ? null : fromRows(rows);
  },
  save: async (values, changes) => {
    let written = 0;
    for (const { group, version, updatedAt, updatedBy } of changes) {
      const key = keyOf(group);
      const saved = await executor()
        .update(settings)
        .set({ value: storedValue(values, group), version, updatedAt, updatedBy })
        .where(and(eq(settings.key, key), lt(settings.version, version)))
        .returning({ key: settings.key });
      written += saved.length;
    }
    return written === changes.length;
  },
  create: async (values, stamp) => {
    const rows = SETTINGS_GROUPS.map((group) => ({
      key: keyOf(group),
      value: storedValue(values, group),
      ...stamp,
    }));
    const added = await executor()
      .insert(settings)
      .values(rows)
      .onConflictDoNothing()
      .returning({ key: settings.key });
    if (added.length === rows.length) return 'created';
    return added.length === 0 ? 'complete' : 'incomplete';
  },
});
