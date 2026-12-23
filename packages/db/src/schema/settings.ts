import { idSchema } from '@uplink/contracts';
import { jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { at, version } from './columns.ts';
import { staff } from './staff.ts';

/**
 * The groups of settings, one row each, so each group changes on its own. Values: `contact`
 * (phone, whatsapp, email), `minSupportedVersion` (per platform), `exchangeRate` (`usdToIqd`),
 * `featureFlags`, and `cities` (the ids of the cities on offer, in order).
 */
export const SETTING_KEYS = [
  'contact',
  'minSupportedVersion',
  'exchangeRate',
  'featureFlags',
  'cities',
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

const cityIdsSchema = idSchema.array();

/** Reads the value of the `cities` row. A value that does not parse is a broken database. */
export const parseOfferedCityIds = (value: unknown): string[] => cityIdsSchema.parse(value);

/** Contact numbers, minimum app versions, the exchange rate and feature flags, by key. */
export const settings = pgTable('settings', {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  version: version(),
  updatedAt: at().notNull().defaultNow(),
  updatedBy: uuid().references(() => staff.id, { onDelete: 'set null' }),
});
