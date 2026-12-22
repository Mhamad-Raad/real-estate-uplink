import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardAuth as source } from '../ckb/dashboard-auth.ts';

export const dashboardAuth = {
  dashboardAuth: { title: 'Sign in', next: 'Next', codeTitle: 'Enter your code' },
} as const satisfies LocaleMessages<typeof source, 'en'>;
