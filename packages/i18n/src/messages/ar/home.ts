import type { LocaleMessages } from '../locale-messages.ts';
import type { home as source } from '../ckb/home.ts';

export const home = {
  home: {
    search: 'ابحث عن منطقة أو شارع أو رمز',
    changeCity: 'غيّر المدينة، الآن {{city}}',
    quick: 'فلاتر سريعة',
    rank: 'رقم {{rank}}',
    emptyTitle: 'لا توجد بيوت هنا بعد',
    emptyBody: 'نضيف بيوتاً في {{city}}. عُد قريباً.',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
