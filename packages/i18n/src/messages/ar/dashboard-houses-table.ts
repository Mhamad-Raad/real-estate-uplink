import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardHousesTable as source } from '../ckb/dashboard-houses-table.ts';

/** The Houses table: search, filters, columns, paging and row actions. */
export const dashboardHousesTable = {
  dashboardHousesTable: {
    label: 'العقارات',
    search: { label: 'ابحث بالرمز أو العنوان', placeholder: 'مثلاً UPL-0012' },
    filters: {
      label: 'التصفية',
      status: 'الحالة',
      deal: 'نوع الصفقة',
      type: 'النوع',
      city: 'المدينة',
      area: 'الحي',
      all: 'الكل',
      areaNeedsCity: 'اختر مدينة أولاً',
      clear: 'إزالة التصفية',
    },
    deal: { sale: 'للبيع', rent: 'للإيجار', installments: 'بالأقساط' },
    columns: {
      photo: 'الصورة',
      code: 'الرمز',
      title: 'العنوان',
      place: 'الموقع',
      type: 'النوع',
      deal: 'الصفقة',
      price: 'السعر عن طريقنا',
      status: 'الحالة',
      updated: 'آخر تعديل',
      actions: 'الإجراءات',
    },
    place: '{{area}}، {{city}}',
    sortBy: 'ترتيب حسب {{column}}',
    actions: {
      open: 'إجراءات {{code}}',
      copy: 'نسخ الرمز',
      copied: 'تم نسخ {{code}}',
      copyFailed: 'تعذّر نسخ الرمز',
    },
    pager: {
      label: 'الصفحات',
      previous: 'الصفحة السابقة',
      next: 'الصفحة التالية',
      showing: 'العقارات من {{from}} إلى {{to}}',
      nextFailed: 'تعذّر تحميل المزيد من العقارات.',
    },
    empty: {
      title: 'لا توجد عقارات بعد',
      body: 'ستظهر العقارات هنا عند إضافتها.',
      filteredTitle: 'لا توجد عقارات تطابق هذه التصفية',
      filteredBody: 'جرّب تصفية أخرى أو أزلها.',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
