import type { LocaleMessages } from '../locale-messages.ts';
import type { map as source } from '../ckb/map.ts';

export const map = {
  map: {
    title: 'الخريطة',
    attribution: 'OpenFreeMap © OpenMapTiles © OpenStreetMap contributors',
    attributionHint: 'يعرض مصدر بيانات الخريطة',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
