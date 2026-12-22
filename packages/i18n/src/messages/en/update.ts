import type { LocaleMessages } from '../locale-messages.ts';
import type { update as source } from '../ckb/update.ts';

export const update = {
  updateRequired: { title: 'Please update the app' },
} as const satisfies LocaleMessages<typeof source, 'en'>;
