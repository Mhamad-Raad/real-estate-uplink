import type { LocaleMessages } from '../locale-messages.ts';
import type { saved as source } from '../ckb/saved.ts';

export const saved = {
  saved: {
    browse: 'تصفّح البيوت',
    emptyTitle: 'لم تحفظ أي بيت بعد',
    emptyBody: 'اضغط على القلب في أي بيت ليبقى هنا.',
    goneTitle: 'هذا البيت لم يعد معروضاً',
    remove: 'إزالة',
    removeCode: 'إزالة {{code}} من المحفوظات',
    loadFailed: 'لم يُحمَّل هذا البيت.',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
