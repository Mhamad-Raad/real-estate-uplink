import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardAdmin as source } from '../ckb/dashboard-admin.ts';

export const dashboardAdmin = { dashboardAdmin: {} } as const satisfies LocaleMessages<
  typeof source,
  'ar'
>;
