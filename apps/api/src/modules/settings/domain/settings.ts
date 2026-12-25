import { VersionConflictError } from '../../../shared/kernel/errors.ts';
import { SettingsRuleError } from './settings-errors.ts';

export type Platform = 'ios' | 'android';

export type ContactNumbers = {
  readonly phone: string;
  readonly whatsapp: string;
  readonly email: string;
};

/** Each group is kept, versioned and audited on its own. */
export type SettingsValues = {
  readonly contact: ContactNumbers;
  readonly minSupportedVersion: Readonly<Record<Platform, string>>;
  /** Dinars for one US dollar, a whole number. */
  readonly usdToIqd: number;
  readonly featureFlags: Readonly<Record<string, boolean>>;
  /** The cities the app offers, in the order it lists them. */
  readonly cityIds: readonly string[];
};

export type SettingsGroup = keyof SettingsValues;

const GROUPS = {
  contact: true,
  minSupportedVersion: true,
  usdToIqd: true,
  featureFlags: true,
  cityIds: true,
} as const satisfies Record<SettingsGroup, true>;

/** Every group once; adding a field to `SettingsValues` without it here fails to compile. */
export const SETTINGS_GROUPS = Object.keys(GROUPS) as readonly SettingsGroup[];

/** When a group last changed and who changed it; null once that account is gone. */
export type GroupChange = {
  readonly version: number;
  readonly updatedAt: Date;
  readonly updatedBy: string | null;
};

export type Settings = {
  readonly values: SettingsValues;
  readonly changes: Readonly<Record<SettingsGroup, GroupChange>>;
};

/** The version staff read and send back: it goes up by one with every save. */
export const settingsVersion = ({ changes }: Settings) =>
  Math.max(...SETTINGS_GROUPS.map((group) => changes[group].version));

/** The newest change of any group. */
export const lastChange = ({ changes }: Settings): GroupChange =>
  SETTINGS_GROUPS.map((group) => changes[group]).reduce((newest, change) =>
    change.updatedAt > newest.updatedAt ? change : newest,
  );

/** The same value, whatever order the keys of its objects come in. */
const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, field]) => [key, canonical(field)]),
  );
};
const sameValue = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

export type SettingsUpdate = {
  readonly changed: readonly SettingsGroup[];
  readonly version: number;
};

/** Checks the version that was read and finds the groups that change. */
export const planUpdate = (current: Settings, next: SettingsValues, version: number) => {
  const currentVersion = settingsVersion(current);
  if (version !== currentVersion) throw new VersionConflictError('settings');
  const changed = SETTINGS_GROUPS.filter((group) => !sameValue(current.values[group], next[group]));
  return { changed, version: currentVersion + 1 } satisfies SettingsUpdate;
};

/** Only cities that are ready (active, with a centre and a map view) can be offered. */
export const ensureCitiesReady = (cityIds: readonly string[], ready: ReadonlySet<string>) => {
  if (!cityIds.every((id) => ready.has(id))) throw new SettingsRuleError('city_not_ready');
};

/** Applies the changed groups, stamped with the new version, the time and who saved them. */
export const applyUpdate = (
  current: Settings,
  next: SettingsValues,
  update: SettingsUpdate,
  stamp: { readonly at: Date; readonly by: string },
): Settings => {
  const changes = { ...current.changes };
  for (const group of update.changed) {
    changes[group] = { version: update.version, updatedAt: stamp.at, updatedBy: stamp.by };
  }
  return { values: next, changes };
};
