import type { LocaleMessages } from '../locale-messages.ts';
import type { contact as source } from '../ckb/contact.ts';

export const contact = {
  contact: {
    title: 'تواصل معنا',
    aboutHouse: 'اسألنا عن {{code}}. رقم صاحب البيت لا يظهر أبداً.',
    general: 'اتصل بنا أو راسلنا على واتساب.',
    call: 'اتصال',
    whatsapp: 'واتساب',
    more: 'تواصل',
    moreHint: 'يفتح طرقاً أخرى للتواصل',
    callUs: 'اتصل بنا',
    whatsappUs: 'راسلنا على واتساب',
    whatsappHouse: 'مرحباً، أنا مهتم بالبيت {{code}}.',
    whatsappGeneral: 'مرحباً، عندي سؤال عن بيت.',
    callFailed: 'تعذّر بدء الاتصال. رقمنا: {{phone}}',
    whatsappFailed: 'تعذّر فتح واتساب. رقمنا: {{phone}}',
    notReady: 'لم يُحمَّل رقمنا بعد. حاول مرة أخرى.',
    callBack: {
      title: 'اتصلوا بي',
      body: 'اترك رقمك ونحن نتصل بك.',
      name: 'اسمك',
      nameMissing: 'من فضلك اكتب اسمك.',
      phoneMissing: 'من فضلك اكتب رقمك.',
      time: 'أفضل وقت للاتصال',
      times: { morning: 'الصباح', afternoon: 'الظهر', evening: 'المساء', any: 'أي وقت' },
      send: 'اتصلوا بي',
      sentTitle: 'سنتصل بك',
      sentBody: 'وصلنا رقمك: {{phone}}. سيتصل بك أحد من فريقنا قريباً.',
      done: 'تم',
    },
    errors: {
      rateLimited: 'محاولات كثيرة. انتظر بضع دقائق ثم حاول مجدداً.',
      gone: 'هذا البيت لم يعد معروضاً. ما زال بإمكانك الاتصال بنا.',
      invalid: 'من فضلك تحقق من اسمك ورقمك.',
      network: 'لا يوجد إنترنت. تحقق من اتصالك وحاول مجدداً.',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
