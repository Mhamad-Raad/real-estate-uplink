import type { LocaleMessages } from '../locale-messages.ts';
import type { update as source } from '../ckb/update.ts';

export const update = {
  updateRequired: { title: 'حدّث التطبيق من فضلك' },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
