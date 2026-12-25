import type { LocaleMessages } from '../locale-messages.ts';
import type { update as source } from '../ckb/update.ts';

export const update = {
  updateRequired: {
    title: 'حدّث التطبيق من فضلك',
    body: 'هذه النسخة ما عادت تشتغل. نزّل النسخة الجديدة من المتجر حتى تكمل.',
    action: 'حدّث الآن',
    storeFailed: 'ما قدرنا نفتح المتجر. ابحث عن {{app}} هناك.',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
