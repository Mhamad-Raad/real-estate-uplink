import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardHousesTable as source } from '../ckb/dashboard-houses-table.ts';

/** The Houses table: search, filters, columns, paging and row actions. */
export const dashboardHousesTable = { dashboardHousesTable: {} } as const satisfies LocaleMessages<
  typeof source,
  'en'
>;
