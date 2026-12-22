import type { LocaleMessages } from '../locale-messages.ts';
import type { onboarding as source } from '../ckb/onboarding.ts';

export const onboarding = {
  language: { title: 'اختر لغتك', label: 'اللغة' },
  intro: { title: 'أهلاً وسهلاً', next: 'التالي' },
  cityPicker: { title: 'اختر مدينتك' },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
