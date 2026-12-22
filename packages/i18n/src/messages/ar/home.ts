import type { LocaleMessages } from '../locale-messages.ts';
import type { home as source } from '../ckb/home.ts';

export const home = {
  home: { search: 'ابحث عن منطقة أو شارع أو رمز' },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
