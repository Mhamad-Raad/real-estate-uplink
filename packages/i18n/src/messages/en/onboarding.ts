import type { LocaleMessages } from '../locale-messages.ts';
import type { onboarding as source } from '../ckb/onboarding.ts';

export const onboarding = {
  language: { title: 'Choose your language', label: 'Language' },
  intro: { title: 'Welcome', next: 'Next' },
  cityPicker: { title: 'Choose your city' },
} as const satisfies LocaleMessages<typeof source, 'en'>;
