import type { LocaleMessages } from '../locale-messages.ts';
import type { backupEmail as source } from '../ckb/backup-email.ts';

export const backupEmail = {
  backupEmail: {
    problem: {
      subject: 'مشكلة في النسخ الاحتياطي في Uplink',
      next: 'يرجى إرسال هذه الرسالة إلى من يدير الخادم. سنذكّرك مرة كل يوم حتى تُحل المشكلة.',
    },
    recovered: {
      subject: 'عاد النسخ الاحتياطي في Uplink إلى العمل',
      body: 'حُلّت مشكلة النسخ الاحتياطي. لا يلزمك فعل شيء.',
    },
    problems: {
      failed: 'فشلت آخر نسخة احتياطية.',
      late: 'لا توجد نسخة احتياطية ناجحة منذ أكثر من 26 ساعة.',
      changesNotSaved:
        'بعض التغييرات الجديدة في قاعدة البيانات لم تصل إلى مكان النسخ الاحتياطي. لا تُحل هذه المشكلة إلا بعد نسخة احتياطية كاملة ناجحة.',
    },
    lastGood: 'آخر نسخة احتياطية ناجحة: {{time}}',
    neverGood: 'لا توجد نسخة احتياطية ناجحة بعد.',
    server: 'الخادم: {{server}}',
  },
} as const satisfies LocaleMessages<typeof source, 'ar'>;
