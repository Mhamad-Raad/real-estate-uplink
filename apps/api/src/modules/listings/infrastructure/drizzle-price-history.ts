import { listingPrices } from '@uplink/db';
import { and, desc, eq, sql } from 'drizzle-orm';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { ListingPriceHistory } from '../application/ports.ts';
import type { PriceHistoryReader } from '../application/read-ports.ts';
import type { PriceField } from '../domain/price-history.ts';
import { atMicros, microsOf } from './micros.ts';

type Column = (typeof listingPrices.$inferSelect)['field'];

const columnOf = (field: PriceField): Column => {
  switch (field) {
    case 'official':
      return 'official_price';
    case 'ours':
      return 'our_price';
    case 'downPayment':
      return 'down_payment';
    case 'monthlyPayment':
      return 'monthly_payment';
    case 'months':
      return 'installment_months';
    case 'deposit':
      return 'deposit';
    default:
      return assertNever(field);
  }
};

const fieldOf = (column: Column): PriceField => {
  switch (column) {
    case 'official_price':
      return 'official';
    case 'our_price':
      return 'ours';
    case 'down_payment':
      return 'downPayment';
    case 'monthly_payment':
      return 'monthlyPayment';
    case 'installment_months':
      return 'months';
    case 'deposit':
      return 'deposit';
    default:
      return assertNever(column);
  }
};

const append =
  (executor: () => Executor): ListingPriceHistory['append'] =>
  async (entries) => {
    if (entries.length === 0) return;
    await executor()
      .insert(listingPrices)
      .values(
        entries.map((entry) => ({
          listingId: entry.listingId,
          field: columnOf(entry.field),
          oldValue: entry.oldValue,
          newValue: entry.newValue,
          currency: entry.currency,
          deal: entry.deal,
          rentPeriod: entry.rentPeriod,
          changedBy: entry.changedBy,
          changedAt: entry.changedAt,
        })),
      );
  };

const list =
  (executor: () => Executor): PriceHistoryReader['list'] =>
  async (listingId, { after, limit }) => {
    const rows = await executor()
      .select({ row: listingPrices, key: microsOf(listingPrices.changedAt) })
      .from(listingPrices)
      .where(
        and(
          eq(listingPrices.listingId, listingId),
          after === null
            ? undefined
            : sql`(${listingPrices.changedAt}, ${listingPrices.id}) < (${atMicros(after.key)}, ${after.id}::uuid)`,
        ),
      )
      .orderBy(desc(listingPrices.changedAt), desc(listingPrices.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(({ row }) => ({
        id: row.id,
        listingId: row.listingId,
        field: fieldOf(row.field),
        oldValue: row.oldValue,
        newValue: row.newValue,
        currency: row.currency,
        deal: row.deal,
        rentPeriod: row.rentPeriod,
        changedBy: row.changedBy,
        changedAt: row.changedAt,
      })),
      next:
        rows.length > limit && last !== undefined
          ? { key: Number(last.key), id: last.row.id }
          : null,
    };
  };

/** The price history in Postgres: rows are only added, on the open unit of work. */
export const createDrizzlePriceHistory = (
  executor: () => Executor,
): ListingPriceHistory & PriceHistoryReader => ({
  append: append(executor),
  list: list(executor),
});
