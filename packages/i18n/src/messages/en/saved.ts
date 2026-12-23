import type { LocaleMessages } from '../locale-messages.ts';
import type { saved as source } from '../ckb/saved.ts';

export const saved = {
  saved: {
    browse: 'Browse houses',
    emptyTitle: 'No saved houses yet',
    emptyBody: 'Tap the heart on a house to keep it here.',
    goneTitle: 'This house is no longer listed',
    remove: 'Remove',
    removeCode: 'Remove {{code}} from saved',
    loadFailed: 'This house did not load.',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
