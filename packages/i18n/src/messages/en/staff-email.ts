import type { LocaleMessages } from '../locale-messages.ts';
import type { staffEmail as source } from '../ckb/staff-email.ts';

export const staffEmail = {
  staffEmail: {
    reset: {
      subject: 'A new password for Uplink',
      body_one:
        "Hi {{name}},\n\nSomeone asked for a new password for your account. To set one, open this link:\n{{link}}\n\nThe link works once and ends in {{count}} hour. If this wasn't you, ignore this email; your password stays the same.",
      body_other:
        "Hi {{name}},\n\nSomeone asked for a new password for your account. To set one, open this link:\n{{link}}\n\nThe link works once and ends in {{count}} hours. If this wasn't you, ignore this email; your password stays the same.",
    },
    invite: {
      subject: 'Welcome to the Uplink team',
      body_one:
        'Hi {{name}},\n\nWe made you an account on the Uplink dashboard. To choose your password, open this link:\n{{link}}\n\nThe link works once and ends in {{count}} hour.',
      body_other:
        'Hi {{name}},\n\nWe made you an account on the Uplink dashboard. To choose your password, open this link:\n{{link}}\n\nThe link works once and ends in {{count}} hours.',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
