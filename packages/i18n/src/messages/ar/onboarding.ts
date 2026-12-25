import type { LocaleMessages } from '../locale-messages.ts';
import type { onboarding as source } from '../ckb/onboarding.ts';

export const onboarding = {
  language: {
    title: 'اختر لغتك',
    label: 'اللغة',
    hint: 'تقدر تغيّرها بعدين من الإعدادات.',
  },
  intro: {
    skip: 'تخطٍّ',
    next: 'التالي',
    start: 'يلّا نبدأ',
    page: 'الصفحة {{current}} من {{total}}',
    tours: {
      title: 'تجوّل داخل كل بيت',
      body: 'شوف كل غرفة بزاوية 360° قبل ما تزور البيت.',
      door: 'المطبخ',
    },
    price: {
      title: 'سعر أفضل عن طريقنا',
      body: 'كل بيت يعرض السعر الرسمي وسعرنا الأقل.',
    },
    contact: {
      title: 'مكان واحد لكل أسئلتك',
      body: 'اتصل بنا أو راسلنا على واتساب، والباقي علينا.',
      call: 'اتصل',
      whatsapp: 'واتساب',
      callBack: 'اتصلوا بي',
      ownerHidden: 'رقم صاحب البيت لا يظهر أبداً',
    },
  },
  cityPicker: {
    title: 'اختر مدينتك',
    reason: 'نعرض بيوت مدينة واحدة في كل مرة. موقعك يبقى على هاتفك.',
    useLocation: 'استخدم موقعي',
    locating: 'نبحث عن مدينتك',
    orPick: 'أو اختر مدينة',
    denied: 'ولا يهمك، اختر مدينتك من الأسفل.',
    notServed: 'لسنا قريبين منك بعد. اختر مدينة من الأسفل.',
    unavailable: 'ما قدرنا نحدد موقعك. اختر مدينتك من الأسفل.',
    current: 'المدينة: {{city}}',
    change: 'تغيير المدينة',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
