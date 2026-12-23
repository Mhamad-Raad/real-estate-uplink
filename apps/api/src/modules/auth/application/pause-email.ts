import { createTranslator } from '@uplink/i18n/messages';
import type { MailMessage } from '../../../shared/kernel/mailer.ts';
import { mayGetPasswordLink, type StaffAccount } from '../domain/staff-account.ts';

/** The member hears that sign-in paused, and so does every other owner, each in their language. */
export const pausedEmails = (
  member: StaffAccount,
  owners: readonly StaffAccount[],
): MailMessage[] => {
  if (!mayGetPasswordLink(member)) return [];
  const own = createTranslator(member.locale).t;
  const toMember = {
    to: member.email,
    subject: own('staffEmail.paused.subject'),
    text: own('staffEmail.paused.body', { name: member.name }),
  };
  const toOwners = owners
    .filter((owner) => owner.id !== member.id && mayGetPasswordLink(owner))
    .map((owner) => {
      const { t } = createTranslator(owner.locale);
      return {
        to: owner.email,
        subject: t('staffEmail.pausedOwner.subject'),
        text: t('staffEmail.pausedOwner.body', { name: member.name }),
      };
    });
  return [toMember, ...toOwners];
};
