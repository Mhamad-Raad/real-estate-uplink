import type { dashboardSettings as source } from '../ckb/dashboard-settings.ts';
import type { LocaleMessages } from '../locale-messages.ts';

export const dashboardSettings = {
  dashboardSettings: {
    personal: 'تفضيلاتك',
    company: 'إعدادات الشركة',
    companyHint: 'ما يعرضه التطبيق لكل زبون. التغييرات تصير فعّالة بمجرد حفظها.',
    contact: 'كيف يتواصل معنا الزبائن',
    phone: 'رقم الهاتف',
    whatsapp: 'رقم واتساب',
    email: 'البريد الإلكتروني',
    emailInvalid: 'اكتب بريداً كاملاً، مثل name@example.com.',
    versions: 'أقدم نسخة مسموحة من التطبيق',
    versionsHint: 'التطبيقات الأقدم تطلب من الزبون التحديث أولاً. اكتبها مثل 1.4.0.',
    ios: 'آيفون',
    android: 'أندرويد',
    versionInvalid: 'اكتب ثلاثة أرقام بينها نقاط، مثل 1.4.0.',
    rate: 'سعر الصرف',
    usdToIqd: 'كم دينار للدولار الواحد',
    rateHint: 'يُستخدم لعرض الأسعار وتصفيتها بالعملتين.',
    rateInvalid: 'اكتب رقماً صحيحاً من {{min}} إلى {{max}}.',
    lastUpdated: 'آخر تغيير للسعر {{date}}',
    stale: 'آخر تغيير لسعر الصرف كان قبل أكثر من {{days}} أيام. تأكد من سعر اليوم.',
    save: 'حفظ الإعدادات',
    saved: 'تم حفظ الإعدادات',
    conflictTitle: 'شخص آخر حفظ الإعدادات قبلك',
    conflictBody:
      'اللي كتبته بعده موجود هنا. أعد التحميل حتى تشوف نسخته، وبعدها سوِّ تغييراتك من جديد.',
    reload: 'إعادة التحميل',
    rules: {
      city_not_ready: 'المدينة المعروضة في التطبيق لازم تكون فعّالة ولها مركز ومنظر خريطة.',
    },
    failed: 'ما نجحت العملية. تأكد من الاتصال وحاول مرة ثانية.',
    readOnly: 'المالك والمدير فقط يقدرون يغيّرون هذه.',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
