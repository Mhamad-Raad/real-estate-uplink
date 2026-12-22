import type { LocaleMessages } from '../locale-messages.ts';
import type { saved as source } from '../ckb/saved.ts';

export const saved = { saved: { browse: 'تصفّح البيوت' } } as const satisfies LocaleMessages<
  typeof source,
  'ar'
>;
