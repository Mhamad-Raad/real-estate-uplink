import type { dashboardActivity as source } from '../ckb/dashboard-activity.ts';
import type { LocaleMessages } from '../locale-messages.ts';

export const dashboardActivity = { dashboardActivity: {} } as const satisfies LocaleMessages<
  typeof source,
  'ar'
>;
