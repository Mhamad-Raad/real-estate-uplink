import type { LocaleMessages } from '../locale-messages.ts';
import type { contact as source } from '../ckb/contact.ts';

export const contact = { contact: { title: 'تواصل معنا' } } as const satisfies LocaleMessages<
  typeof source,
  'ar'
>;
