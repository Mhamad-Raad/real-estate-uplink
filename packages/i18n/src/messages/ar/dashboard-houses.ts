import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardHouses as source } from '../ckb/dashboard-houses.ts';

export const dashboardHouses = {
  dashboardHouses: {
    edit: 'تعديل {{code}}',
    editorTitle: 'العقار {{code}}',
    sections: 'أقسام العقار',
    status: {
      draft: 'مسودة',
      in_review: 'قيد المراجعة',
      rejected: 'مرفوض',
      published: 'منشور',
      reserved: 'محجوز',
      sold: 'مباع',
      rented: 'مؤجّر',
      archived: 'مؤرشف',
    },
    tabs: {
      details: 'التفاصيل',
      prices: 'الأسعار',
      location: 'الموقع',
      photos: 'الصور',
      tour: 'جولة 360°',
      translations: 'الترجمات',
      history: 'السجل',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
