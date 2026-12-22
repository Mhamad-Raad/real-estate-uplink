import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardAuth as source } from '../ckb/dashboard-auth.ts';

export const dashboardAuth = {
  dashboardAuth: { title: 'تسجيل الدخول', next: 'التالي', codeTitle: 'أدخل الرمز' },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
