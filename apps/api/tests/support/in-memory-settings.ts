import type {
  CityDirectory,
  OfferedCity,
  SettingsRepository,
} from '../../src/modules/settings/application/ports.ts';
import type {
  GroupChange,
  Settings,
  SettingsValues,
} from '../../src/modules/settings/domain/settings.ts';

/** Same rules as the Postgres repository: whole settings or nothing. */
export class InMemorySettingsRepository implements SettingsRepository {
  stored: Settings | null;

  constructor(stored: Settings | null) {
    this.stored = stored;
  }

  /** What `load` answers instead of the stored settings, to act out a write in between. */
  staleRead: Settings | null = null;

  readonly load: SettingsRepository['load'] = () => Promise.resolve(this.staleRead ?? this.stored);

  readonly save: SettingsRepository['save'] = (values, changes) => {
    if (this.stored === null) throw new Error('Nothing to save over');
    const next = { ...this.stored.changes };
    if (changes.some(({ group, version }) => next[group].version >= version)) {
      return Promise.resolve(false);
    }
    for (const { group, ...change } of changes) next[group] = change;
    this.stored = { values, changes: next };
    return Promise.resolve(true);
  };

  readonly create = (values: SettingsValues, stamp: GroupChange) => {
    if (this.stored !== null) return Promise.resolve('complete' as const);
    const changes = {
      contact: stamp,
      minSupportedVersion: stamp,
      usdToIqd: stamp,
      featureFlags: stamp,
      cityIds: stamp,
    };
    this.stored = { values, changes };
    return Promise.resolve('created' as const);
  };
}

export const cityDirectory = (cities: readonly OfferedCity[]): CityDirectory => ({
  readyCities: (ids) => Promise.resolve(cities.filter(({ id }) => ids.includes(id))),
  allReadyCities: () => Promise.resolve([...cities]),
});
