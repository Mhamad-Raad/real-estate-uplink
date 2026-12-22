import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardTours as source } from '../ckb/dashboard-tours.ts';

export const dashboardTours = {
  dashboardTours: { edit: 'تعديل جولة {{code}}', editorTitle: 'جولة {{code}}' },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
