import type { LocaleMessages } from '../locale-messages.ts';
import type { submit as source } from '../ckb/submit.ts';

export const submit = {
  submit: { send: 'أرسل', sentTitle: 'وصلنا بيتك' },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
