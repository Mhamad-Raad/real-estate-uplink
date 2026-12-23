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
    paused: {
      subject: 'Sign-in to Uplink was paused',
      body: "Hi {{name}},\n\nSomeone typed a wrong password or code for your account too many times, so sign-in is paused for a while. If this wasn't you, set a new password from the sign-in page: that also opens sign-in again.",
    },
    pausedOwner: {
      subject: 'Sign-in paused for a team member',
      body: 'Sign-in for {{name}} was paused after too many wrong passwords or codes. If they did not do this, someone may be trying to get into their account.',
    },
    changed: {
      password: {
        subject: 'Your Uplink password was changed',
        body: "Hi {{name}},\n\nThe password of your account was just changed. If this wasn't you, set a new password from the sign-in page now and tell the owner.",
      },
      reset: {
        subject: 'Your Uplink password was reset',
        body: "Hi {{name}},\n\nA new password was just set for your account from a reset link. If this wasn't you, ask for a new link from the sign-in page now and tell the owner.",
      },
      twoFactorOff: {
        subject: 'Two-factor sign-in was turned off',
        body: "Hi {{name}},\n\nTwo-factor sign-in was just turned off for your account. If this wasn't you, set a new password from the sign-in page now and tell the owner.",
      },
      twoFactorMoved: {
        subject: 'Your sign-in codes moved to a new phone',
        body: "Hi {{name}},\n\nThe codes for signing in to your account now come from a new authenticator app; the old one stopped working. If this wasn't you, set a new password from the sign-in page now and tell the owner.",
      },
      backupCodes: {
        subject: 'New backup codes for Uplink',
        body: "Hi {{name}},\n\nNew backup codes were made for your account; the old ones stopped working. If this wasn't you, set a new password from the sign-in page now and tell the owner.",
      },
    },
    changedOwner: {
      password: {
        subject: 'A team member changed their password',
        body: '{{name}} changed their password. If they did not do this, someone may be in their account.',
      },
      reset: {
        subject: 'A team member reset their password',
        body: '{{name}} set a new password from a reset link. If they did not do this, someone may have their email.',
      },
      twoFactorOff: {
        subject: 'A team member turned off two-factor sign-in',
        body: '{{name}} turned off two-factor sign-in. If they did not do this, someone may be in their account.',
      },
      twoFactorMoved: {
        subject: 'A team member moved two-factor to a new phone',
        body: '{{name}} moved their sign-in codes to a new authenticator app. If they did not do this, someone may be in their account.',
      },
      backupCodes: {
        subject: 'A team member made new backup codes',
        body: '{{name}} made new backup codes. If they did not do this, someone may be in their account.',
      },
    },
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
