import { listings } from '@uplink/db';
import { type SQL, sql, type SQLWrapper } from 'drizzle-orm';

/**
 * An amount in a house's currency as US cents, in SQL: the same whole cents as the domain's
 * `toUsdCents` (a test compares them). `usdToIqd` is a whole number of dinars.
 */
export const usdCentsOf = (amount: SQLWrapper, usdToIqd: SQLWrapper): SQL =>
  sql`case ${listings.currency} when 'USD' then ${amount}
      else round(${amount} * 100::numeric / ${usdToIqd}) end`;
