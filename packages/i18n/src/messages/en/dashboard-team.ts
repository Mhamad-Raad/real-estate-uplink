import type { dashboardTeam as source } from '../ckb/dashboard-team.ts';
import type { LocaleMessages } from '../locale-messages.ts';

export const dashboardTeam = { dashboardTeam: {} } as const satisfies LocaleMessages<
  typeof source,
  'en'
>;
