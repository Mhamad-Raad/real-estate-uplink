import type { LocaleMessages } from '../locale-messages.ts';
import type { listing as source } from '../ckb/listing.ts';

export const listing = {
  listing: { title: 'تفاصيل البيت', walkInside: 'ادخل البيت' },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
