import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardSubmissions as source } from '../ckb/dashboard-submissions.ts';

export const dashboardSubmissions = { dashboardSubmissions: {} } as const satisfies LocaleMessages<
  typeof source,
  'en'
>;
