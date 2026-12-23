import type {
  CityDirectory,
  OfferedCity,
  SettingsRepository,
} from '../../src/modules/settings/application/ports.ts';
import type { Settings } from '../../src/modules/settings/domain/settings.ts';

/** Same rules as the Postgres repository: whole settings or nothing. */
export class InMemorySettingsRepository implements SettingsRepository {
  stored: Settings | null;

  constructor(stored: Settings | null) {
    this.stored = stored;
  }

  readonly load: SettingsRepository['load'] = () => Promise.resolve(this.stored);

  readonly save: SettingsRepository['save'] = (values, changes) => {
    if (this.stored === null) throw new Error('Nothing to save over');
    const next = { ...this.stored.changes };
    for (const { group, ...change } of changes) next[group] = change;
    this.stored = { values, changes: next };
    return Promise.resolve();
  };
}

export const cityDirectory = (cities: readonly OfferedCity[]): CityDirectory => ({
  readyCities: (ids) => Promise.resolve(cities.filter(({ id }) => ids.includes(id))),
});
