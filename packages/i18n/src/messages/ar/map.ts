import type { LocaleMessages } from '../locale-messages.ts';
import type { map as source } from '../ckb/map.ts';

export const map = {
  map: {
    title: 'الخريطة',
    attribution: 'OpenFreeMap © OpenMapTiles © OpenStreetMap contributors',
    openCluster: 'افتح أكبر مجموعة',
    openPin: 'افتح بيتاً',
    clusterOpened: 'فُتحت {{houses}} عند التكبير {{zoom}}',
    noCluster: 'لا توجد مجموعة على الشاشة',
    attributionHint: 'يعرض مصدر بيانات الخريطة',
    frameRate_zero: 'JS: {{fps}} إطار في الثانية، بلا إطارات بطيئة',
    frameRate_one: 'JS: {{fps}} إطار في الثانية، إطار بطيء واحد',
    frameRate_two: 'JS: {{fps}} إطار في الثانية، إطاران بطيئان',
    frameRate_few: 'JS: {{fps}} إطار في الثانية، {{count}} إطارات بطيئة',
    frameRate_many: 'JS: {{fps}} إطار في الثانية، {{count}} إطاراً بطيئاً',
    frameRate_other: 'JS: {{fps}} إطار في الثانية، {{count}} إطار بطيء',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
