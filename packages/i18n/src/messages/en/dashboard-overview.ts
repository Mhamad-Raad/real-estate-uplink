import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardOverview as source } from '../ckb/dashboard-overview.ts';

export const dashboardOverview = { dashboardOverview: {} } as const satisfies LocaleMessages<
  typeof source,
  'en'
>;
