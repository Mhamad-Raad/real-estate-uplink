import { usdToIqdSchema } from '@uplink/contracts';
import { settings, type SettingKey } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { ExchangeRate } from '../application/ports.ts';
import { ExchangeRateUnavailableError } from '../domain/listing-errors.ts';

const EXCHANGE_RATE: SettingKey = 'exchangeRate';
const storedSchema = z.object({ usdToIqd: usdToIqdSchema });

/** The rate staff set in Settings, read without a lock (the recompute job follows changes, #67). */
export const createSettingsExchangeRate = (executor: () => Executor): ExchangeRate => ({
  usdToIqd: async () => {
    const [row] = await executor()
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, EXCHANGE_RATE));
    if (row === undefined) throw new ExchangeRateUnavailableError();
    return storedSchema.parse(row.value).usdToIqd;
  },
});
