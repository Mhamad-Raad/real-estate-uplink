import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardLeads as source } from '../ckb/dashboard-leads.ts';

export const dashboardLeads = { dashboardLeads: {} } as const satisfies LocaleMessages<
  typeof source,
  'en'
>;
