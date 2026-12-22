import type { dashboardHomeSections as source } from '../ckb/dashboard-home-sections.ts';
import type { LocaleMessages } from '../locale-messages.ts';

export const dashboardHomeSections = {
  dashboardHomeSections: {},
} as const satisfies LocaleMessages<typeof source, 'ar'>;
