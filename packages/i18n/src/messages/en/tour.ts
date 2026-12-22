import type { LocaleMessages } from '../locale-messages.ts';
import type { tour as source } from '../ckb/tour.ts';

export const tour = {
  tour: {
    label: '360° tour. Drag to look around.',
    unsupported: 'This phone cannot show the 360° tour.',
    title: '360° tour',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
