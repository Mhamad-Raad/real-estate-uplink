import { createTranslator } from '@uplink/i18n/messages';
import type { MailMessage } from '../../../shared/kernel/mailer.ts';
import type { StaffAccount } from '../domain/staff-account.ts';

export type PasswordEmailKind = 'reset' | 'invite';

/** The email with the set-password link, in the member's language. */
export const passwordEmail = (
  kind: PasswordEmailKind,
  staff: Pick<StaffAccount, 'email' | 'name' | 'locale'>,
  link: string,
  validHours: number,
): MailMessage => {
  const { t } = createTranslator(staff.locale);
  const values = { name: staff.name, link, count: validHours };
  return kind === 'reset'
    ? {
        to: staff.email,
        subject: t('staffEmail.reset.subject'),
        text: t('staffEmail.reset.body', values),
      }
    : {
        to: staff.email,
        subject: t('staffEmail.invite.subject'),
        text: t('staffEmail.invite.body', values),
      };
};
