import { idSchema } from '@uplink/contracts';
import { settings, type SettingKey } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { OfferedCities } from '../application/ports.ts';

const CITIES: SettingKey = 'cities';
const cityIdsSchema = z.array(idSchema);

/**
 * Reads the cities on offer from the settings. The row is locked, so a city cannot be put on
 * offer while it is being archived.
 */
export const createSettingsOfferedCities = (executor: () => Executor): OfferedCities => ({
  isOffered: async (cityId) => {
    const [row] = await executor()
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, CITIES))
      .for('share');
    if (row === undefined) return false;
    return cityIdsSchema.parse(row.value).includes(cityId);
  },
});
