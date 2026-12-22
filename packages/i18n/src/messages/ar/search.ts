import type { LocaleMessages } from '../locale-messages.ts';
import type { search as source } from '../ckb/search.ts';

export const search = {
  search: { title: 'البحث والتصفية', show: 'اعرض البيوت', results: 'النتائج' },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
