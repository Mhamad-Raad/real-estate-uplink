import { z } from 'zod';
import { citySchema } from './area.ts';
import { platformSchema } from './shared/enums.ts';
import { idSchema, instantSchema, versionSchema } from './shared/ids.ts';
import { usdToIqdSchema } from './shared/money.ts';
import { phoneSchema } from './shared/phone.ts';

/** An app version such as 1.4.0. */
export const appVersionSchema = z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/);

/** The numbers customers reach Uplink on. Owners' numbers never appear anywhere public. */
export const contactSchema = z.strictObject({
  phone: phoneSchema,
  whatsapp: phoneSchema,
  email: z.email().max(254),
});

export const exchangeRateSchema = z.strictObject({
  /** Dinars for one US dollar. */
  usdToIqd: usdToIqdSchema,
  updatedAt: instantSchema,
});

export const featureFlagsSchema = z.record(
  z.string().regex(/^[a-z][a-zA-Z0-9]{0,39}$/),
  z.boolean(),
);

export const MAX_OFFERED_CITIES = 20;

/** `GET /v1/public/app-config`: what the app needs before its first screen. */
export const appConfigSchema = z.strictObject({
  contact: contactSchema,
  /** Builds below this show the "please update" screen. */
  minSupportedVersion: z.record(platformSchema, appVersionSchema),
  exchangeRate: exchangeRateSchema,
  cities: z.array(citySchema).min(1).max(MAX_OFFERED_CITIES),
  featureFlags: featureFlagsSchema,
});

const settingsWriteShape = {
  contact: contactSchema,
  minSupportedVersion: z.record(platformSchema, appVersionSchema),
  usdToIqd: usdToIqdSchema,
  featureFlags: featureFlagsSchema,
  /** The cities the app offers, in the order it lists them. */
  cityIds: z
    .array(idSchema)
    .min(1)
    .max(MAX_OFFERED_CITIES)
    .refine((ids) => new Set(ids).size === ids.length, 'A city is listed twice.'),
};

/**
 * The Settings screen. The dashboard warns when the exchange rate is older than 7 days. Who
 * changed something is null once that team member's account is gone.
 */
export const staffSettingsSchema = z.strictObject({
  ...settingsWriteShape,
  usdToIqdUpdatedAt: instantSchema,
  usdToIqdUpdatedBy: idSchema.nullable(),
  version: versionSchema,
  updatedAt: instantSchema,
  updatedBy: idSchema.nullable(),
});

/** The values staff set, as the first settings of a new database are given. */
export const settingsValuesSchema = z.strictObject(settingsWriteShape);

export const updateSettingsRequestSchema = z.strictObject({
  ...settingsWriteShape,
  version: versionSchema,
});

/** Every rule the API names in `details.rule` when it refuses a settings save with `VALIDATION_FAILED`. */
export const settingsRuleCodes = ['city_not_ready'] as const;
export type SettingsRuleCode = (typeof settingsRuleCodes)[number];

export const STALE_RATE_DAYS = 7;
const DAY_MS = 86_400_000;

export const isExchangeRateStale = (updatedAt: string, now: Date) =>
  now.getTime() - Date.parse(updatedAt) > STALE_RATE_DAYS * DAY_MS;

/** Whether a build must update: compares 1.10.0 above 1.9.9, part by part. */
export const isBelowVersion = (version: string, minimum: string) => {
  const parts = (text: string) => text.split('.').map(Number);
  const [have, need] = [parts(version), parts(minimum)];
  for (let i = 0; i < need.length; i += 1) {
    const difference = (have[i] ?? 0) - (need[i] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  return false;
};

export type Contact = z.infer<typeof contactSchema>;
export type AppConfig = z.infer<typeof appConfigSchema>;
export type StaffSettings = z.infer<typeof staffSettingsSchema>;
export type UpdateSettingsRequest = z.infer<typeof updateSettingsRequestSchema>;
