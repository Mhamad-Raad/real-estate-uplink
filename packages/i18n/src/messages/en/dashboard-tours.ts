import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardTours as source } from '../ckb/dashboard-tours.ts';

export const dashboardTours = {
  dashboardTours: { edit: 'Edit the tour of {{code}}', editorTitle: 'Tour of {{code}}' },
} as const satisfies LocaleMessages<typeof source, 'en'>;
