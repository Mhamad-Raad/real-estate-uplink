import type { dashboardTeam as source } from '../ckb/dashboard-team.ts';
import type { LocaleMessages } from '../locale-messages.ts';

export const dashboardTeam = {
  dashboardTeam: {
    roles: {
      owner: 'المالك',
      admin: 'مدير',
      agent: 'وكيل',
      photographer: 'مصوّر',
      viewer: 'مشاهد',
    },
    actAs: 'العمل بدور (تجريبي)',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
