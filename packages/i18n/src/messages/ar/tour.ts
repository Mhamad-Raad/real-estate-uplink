import type { LocaleMessages } from '../locale-messages.ts';
import type { tour as source } from '../ckb/tour.ts';

export const tour = {
  tour: {
    label: 'جولة 360°. اسحب لترى المكان من حولك.',
    unsupported: 'هذا الهاتف لا يستطيع عرض جولة 360°.',
    title: 'جولة 360°',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
