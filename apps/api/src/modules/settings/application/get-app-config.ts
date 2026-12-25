import { SettingsMissingError } from '../domain/settings-errors.ts';
import type { Settings } from '../domain/settings.ts';
import type { CityDirectory, OfferedCity, SettingsRepository } from './ports.ts';

export type AppConfigData = {
  readonly settings: Settings;
  /** The cities on offer that are ready, in the order of the settings. */
  readonly cities: readonly OfferedCity[];
};

/**
 * What the app needs before its first screen. Without settings or a single city to offer, the app
 * cannot start, so the API says it is not ready rather than send half a config.
 */
export const createGetAppConfig =
  (settings: SettingsRepository, directory: CityDirectory) => async (): Promise<AppConfigData> => {
    const found = await settings.load({ lock: false });
    if (found === null) throw new SettingsMissingError();
    const ready = await directory.readyCities(found.values.cityIds);
    const byId = new Map(ready.map((city) => [city.id, city]));
    const cities = found.values.cityIds.flatMap((id) => byId.get(id) ?? []);
    if (cities.length === 0) throw new SettingsMissingError();
    return { settings: found, cities };
  };
