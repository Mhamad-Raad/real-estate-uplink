import { listings, settings, type SettingKey } from '@uplink/db';
import { sql } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import { usdCentsOf } from './usd-cents.ts';

const EXCHANGE_RATE: SettingKey = 'exchangeRate';
const BATCH_SIZE = 500;

/**
 * One statement: finds up to `batchSize` houses whose US price is not their price at the rate now
 * in the settings, and sets it. Returns how many it set. A house someone is writing is skipped,
 * so it never waits for anyone and cannot deadlock.
 */
export const recomputeUsdPricesOnce = async (db: Executor, batchSize: number): Promise<number> => {
  const cents = usdCentsOf(listings.ourPrice, sql`rate.usd_to_iqd`);
  const result = await db.execute(sql`
    with rate as materialized (
      select (${settings.value} ->> 'usdToIqd')::int as usd_to_iqd
      from ${settings} where ${settings.key} = ${EXCHANGE_RATE}
    ), due as materialized (
      select ${listings.id} as id from ${listings}, rate
      where ${listings.priceUsdCents} <> ${cents}
      limit ${batchSize}
      for no key update of ${listings} skip locked
    )
    update ${listings} set price_usd_cents = ${cents}
    from rate, due where ${listings.id} = due.id`);
  return result.rowCount ?? 0;
};

/**
 * Brings every house's US price (`price_usd_cents`, for filters and sorting) in line with the
 * exchange rate. The worker runs it every minute. It compares prices with the rate instead of
 * following a "rate changed" message, so nothing can be missed: a save that still used the old
 * rate, a run that died halfway, a second change of the rate or an older API during a deploy all
 * leave a wrong price that the next run finds. Batches commit one by one, so a house is held only
 * for one short statement.
 *
 * It leaves `version` and `updated_at` alone: no price changed, so a staff edit begun before
 * still saves. The audit log has the change of the rate itself (`settings.update`).
 */
export const recomputeUsdPrices = async (
  db: Executor,
  { batchSize = BATCH_SIZE }: { readonly batchSize?: number } = {},
): Promise<number> => {
  let total = 0;
  for (;;) {
    const changed = await recomputeUsdPricesOnce(db, batchSize);
    total += changed;
    if (changed < batchSize) return total;
  }
};
