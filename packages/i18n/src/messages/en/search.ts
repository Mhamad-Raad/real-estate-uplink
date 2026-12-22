import type { LocaleMessages } from '../locale-messages.ts';
import type { search as source } from '../ckb/search.ts';

export const search = {
  search: { title: 'Search and filters', show: 'Show houses', results: 'Results' },
} as const satisfies LocaleMessages<typeof source, 'en'>;
