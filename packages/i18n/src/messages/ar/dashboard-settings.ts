import type { dashboardSettings as source } from '../ckb/dashboard-settings.ts';
import type { LocaleMessages } from '../locale-messages.ts';

export const dashboardSettings = { dashboardSettings: {} } as const satisfies LocaleMessages<
  typeof source,
  'ar'
>;
