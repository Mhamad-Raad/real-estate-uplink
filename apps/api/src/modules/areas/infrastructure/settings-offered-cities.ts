import { parseOfferedCityIds, settings, type SettingKey } from '@uplink/db';
import { eq } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { OfferedCities } from '../application/ports.ts';

const CITIES: SettingKey = 'cities';

/**
 * Reads the cities on offer from the settings. With `lock` the row is held until the work ends,
 * so a city cannot be put on offer while it is being archived.
 */
export const createSettingsOfferedCities = (executor: () => Executor): OfferedCities => ({
  isOffered: async (cityId, { lock }) => {
    const query = executor()
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, CITIES));
    const [row] = lock ? await query.for('share') : await query;
    if (row === undefined) return false;
    return parseOfferedCityIds(row.value).includes(cityId);
  },
});
