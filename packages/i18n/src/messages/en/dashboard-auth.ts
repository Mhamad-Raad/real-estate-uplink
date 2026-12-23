import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardAuth as source } from '../ckb/dashboard-auth.ts';

export const dashboardAuth = {
  dashboardAuth: {
    title: 'Sign in',
    intro: 'Use your team email and password.',
    next: 'Next',
    codeTitle: 'Enter your code',
    codeIntro: 'Type the six-digit code from your authenticator app.',
    email: 'Email',
    password: 'Password',
    code: 'Six-digit code',
    signIn: 'Sign in',
    back: 'Back to email and password',
    errors: {
      emailInvalid: 'Enter a valid email.',
      passwordMissing: 'Enter your password.',
      codeInvalid: 'The code is six digits.',
      wrongDetails_one: 'The email or password is wrong. {{count}} try left.',
      wrongDetails_other: 'The email or password is wrong. {{count}} tries left.',
      locked_one: 'Too many wrong tries. Try again in {{count}} minute.',
      locked_other: 'Too many wrong tries. Try again in {{count}} minutes.',
      wrongCode_one: 'That code is wrong. {{count}} try left.',
      wrongCode_other: 'That code is wrong. {{count}} tries left.',
      tooManyCodes: 'Too many wrong codes. Start again.',
      expired: 'This step timed out. Start again.',
      noChallenge: 'Enter your email and password first.',
      failed: 'Could not sign you in. Please try again.',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
