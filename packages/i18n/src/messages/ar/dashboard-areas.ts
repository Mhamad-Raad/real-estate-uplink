import type { dashboardAreas as source } from '../ckb/dashboard-areas.ts';
import type { LocaleMessages } from '../locale-messages.ts';

export const dashboardAreas = { dashboardAreas: {} } as const satisfies LocaleMessages<
  typeof source,
  'ar'
>;
