import type { LocaleMessages } from '../locale-messages.ts';
import type { home as source } from '../ckb/home.ts';

export const home = {
  home: { search: 'Search area, street or code' },
} as const satisfies LocaleMessages<typeof source, 'en'>;
