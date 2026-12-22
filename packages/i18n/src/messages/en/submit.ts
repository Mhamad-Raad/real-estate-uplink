import type { LocaleMessages } from '../locale-messages.ts';
import type { submit as source } from '../ckb/submit.ts';

export const submit = {
  submit: { send: 'Send', sentTitle: 'We got your house' },
} as const satisfies LocaleMessages<typeof source, 'en'>;
