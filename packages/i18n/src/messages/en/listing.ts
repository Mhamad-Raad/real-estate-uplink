import type { LocaleMessages } from '../locale-messages.ts';
import type { listing as source } from '../ckb/listing.ts';

export const listing = {
  listing: { title: 'House details', walkInside: 'Walk inside' },
} as const satisfies LocaleMessages<typeof source, 'en'>;
