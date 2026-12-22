import type { LocaleMessages } from '../locale-messages.ts';
import type { settings as source } from '../ckb/settings.ts';

export const settings = {
  appearance: { label: 'Appearance', system: 'Automatic', light: 'Light', dark: 'Dark' },
  settings: { about: 'About Uplink', privacy: 'Privacy policy', terms: 'Terms of use' },
} as const satisfies LocaleMessages<typeof source, 'en'>;
