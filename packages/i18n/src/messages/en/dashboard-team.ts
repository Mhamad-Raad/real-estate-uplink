import type { dashboardTeam as source } from '../ckb/dashboard-team.ts';
import type { LocaleMessages } from '../locale-messages.ts';

export const dashboardTeam = {
  dashboardTeam: {
    roles: {
      owner: 'Owner',
      admin: 'Admin',
      agent: 'Agent',
      photographer: 'Photographer',
      viewer: 'Viewer',
    },
    actAs: 'Act as (sample)',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
