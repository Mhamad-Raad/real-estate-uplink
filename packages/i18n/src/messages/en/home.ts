import type { LocaleMessages } from '../locale-messages.ts';
import type { home as source } from '../ckb/home.ts';

export const home = {
  home: {
    search: 'Search area, street or code',
    changeCity: 'Change city, now {{city}}',
    quick: 'Quick filters',
    rank: 'Number {{rank}}',
    emptyTitle: 'No houses here yet',
    emptyBody: 'We are adding houses in {{city}}. Check back soon.',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
