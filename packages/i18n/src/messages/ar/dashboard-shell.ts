import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardShell as source } from '../ckb/dashboard-shell.ts';

export const dashboardShell = {
  dashboard: {
    skipToContent: 'انتقل إلى المحتوى',
    notifications: 'الإشعارات',
    leaveWarning: 'تطلع بدون ما تحفظ تغييراتك؟',
    sampleNote: 'بيانات تجريبية: مو حقيقية، وأي تغيير تسويه هنا ما ينحفظ.',
    sampleToursNote: 'العقارات هنا حقيقية، بس جولاتها تجريبية: أي تغيير تسويه بالجولة ما ينحفظ.',
    nav: {
      label: 'الأقسام',
      open: 'فتح الأقسام',
      houses: 'العقارات',
      tours: 'جولات 360°',
      submissions: 'العقارات المرسلة',
      leads: 'الطلبات',
      settings: 'الإعدادات',
      overview: 'نظرة عامة',
      homeSections: 'أقسام الرئيسية',
      areas: 'المناطق',
      team: 'الفريق',
      activity: 'سجل النشاط',
    },
    account: {
      label: 'حسابك',
      staff: 'موظف',
      signOut: 'تسجيل الخروج',
      signOutFailed: 'تعذّر تسجيل الخروج. تحقق من الاتصال وحاول مرة أخرى.',
      ended: 'انتهت جلستك. انسخ اللي كتبته وبعدها أعد تحميل الصفحة حتى تسجل دخولك من جديد.',
      changed: 'شخص ثاني سجل دخوله هنا، أو تغيّر دورك. انسخ اللي كتبته وبعدها أعد تحميل الصفحة.',
    },
    soon: { title: 'هذا القسم قريباً', body: 'سنبنيه في الخطوة القادمة.' },
    notFound: {
      title: 'هذه الصفحة غير موجودة',
      body: 'الرابط خطأ أو الصفحة حُذفت.',
      home: 'اذهب إلى العقارات',
    },
    table: { code: 'الرمز', house: 'العقار', area: 'المنطقة', status: 'الحالة', price: 'السعر' },
    form: {
      title: 'عنوان العقار',
      titleHint: 'قصير وواضح، مثل «بيت جديد مع حديقة».',
      notes: 'ملاحظات داخلية',
      type: 'النوع',
      choose: 'اختر',
      published: 'منشور',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
