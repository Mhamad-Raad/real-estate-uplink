import type { LocaleMessages } from '../locale-messages.ts';
import type { update as source } from '../ckb/update.ts';

export const update = {
  updateRequired: {
    title: 'Please update the app',
    body: 'This version no longer works. Get the new one from the store to keep going.',
    action: 'Update now',
    storeFailed: "We couldn't open the store. Please look for {{app}} there.",
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
