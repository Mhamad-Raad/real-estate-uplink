import type { LocaleMessages } from '../locale-messages.ts';
import type { saved as source } from '../ckb/saved.ts';

export const saved = { saved: { browse: 'Browse houses' } } as const satisfies LocaleMessages<
  typeof source,
  'en'
>;
