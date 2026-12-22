import type { LocaleMessages } from '../locale-messages.ts';
import type { settings as source } from '../ckb/settings.ts';

export const settings = {
  appearance: { label: 'المظهر', system: 'تلقائي', light: 'فاتح', dark: 'داكن' },
  settings: { about: 'عن Uplink', privacy: 'سياسة الخصوصية', terms: 'شروط الاستخدام' },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
