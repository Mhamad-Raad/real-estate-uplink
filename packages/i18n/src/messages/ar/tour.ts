import type { LocaleMessages } from '../locale-messages.ts';
import type { tour as source } from '../ckb/tour.ts';

export const tour = {
  tour: {
    label: 'جولة 360°. اسحب لترى المكان من حولك.',
    unsupported: 'هذا الهاتف لا يستطيع عرض جولة 360°.',
    unsupportedBody: 'بدلاً منها، هذه صور البيت.',
    title: 'جولة 360°',
    loading: 'جارٍ فتح الجولة',
    notFoundTitle: 'لم نجد هذه الجولة',
    notFoundBody: 'ربما بيع البيت، أو ليس له جولة بعد، أو الرمز غير صحيح.',
    rooms: 'الغرف',
    roomsTitle: 'اختر غرفة',
    currentRoom: 'أنت هنا',
    info: 'عن هذه الجولة',
    tipDrag: 'اسحب لتتفرّج حولك.',
    tipDoor: 'اضغط على باب حتى تدخل الغرفة التالية.',
    tipPoint: 'اضغط على نقطة لتعرف أكثر.',
    ask: 'اسأل عن هذا البيت',
    sample: 'جولة تجريبية. الغرف ليست حقيقية.',
    gyroscope: 'تفرّج بتحريك هاتفك',
    gyroscopeHint: 'حرّك هاتفك حتى تتفرّج حولك',
    gyroscopeDenied: 'إذن الحركة مقفول. تقدر تسحب للتفرّج.',
    gyroscopeUnavailable: 'هذا الهاتف لا يتابع الحركة. اسحب للتفرّج.',
    lowMemory: 'نعرض صوراً أخف حتى نوفّر الذاكرة.',
    photo: 'صورة البيت',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
