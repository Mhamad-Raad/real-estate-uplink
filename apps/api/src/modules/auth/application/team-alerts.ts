import { createTranslator } from '@uplink/i18n/messages';
import type { Background } from '../../../shared/kernel/background.ts';
import type { Mailer, MailMessage } from '../../../shared/kernel/mailer.ts';
import { mayGetPasswordLink, type StaffAccount } from '../domain/staff-account.ts';
import type { StaffRepository } from './ports.ts';

/** Things a member and the owners hear about, in case it was not the member. */
export type AlertKind =
  'paused' | 'password' | 'reset' | 'twoFactorOff' | 'twoFactorMoved' | 'backupCodes';

const MEMBER_KEYS = {
  paused: 'staffEmail.paused',
  password: 'staffEmail.changed.password',
  reset: 'staffEmail.changed.reset',
  twoFactorOff: 'staffEmail.changed.twoFactorOff',
  twoFactorMoved: 'staffEmail.changed.twoFactorMoved',
  backupCodes: 'staffEmail.changed.backupCodes',
} as const;

const OWNER_KEYS = {
  paused: 'staffEmail.pausedOwner',
  password: 'staffEmail.changedOwner.password',
  reset: 'staffEmail.changedOwner.reset',
  twoFactorOff: 'staffEmail.changedOwner.twoFactorOff',
  twoFactorMoved: 'staffEmail.changedOwner.twoFactorMoved',
  backupCodes: 'staffEmail.changedOwner.backupCodes',
} as const;

/** The member hears about it, and so does every other owner, each in their language. */
export const alertEmails = (
  kind: AlertKind,
  member: StaffAccount,
  owners: readonly StaffAccount[],
): MailMessage[] => {
  if (!mayGetPasswordLink(member)) return [];
  const own = createTranslator(member.locale).t;
  const toMember = {
    to: member.email,
    subject: own(`${MEMBER_KEYS[kind]}.subject`),
    text: own(`${MEMBER_KEYS[kind]}.body`, { name: member.name }),
  };
  const toOwners = owners
    .filter((owner) => owner.id !== member.id && mayGetPasswordLink(owner))
    .map((owner) => {
      const { t } = createTranslator(owner.locale);
      return {
        to: owner.email,
        subject: t(`${OWNER_KEYS[kind]}.subject`),
        text: t(`${OWNER_KEYS[kind]}.body`, { name: member.name }),
      };
    });
  return [toMember, ...toOwners];
};

export type AlertDependencies = {
  readonly staff: StaffRepository;
  readonly mailer: Mailer;
  readonly background: Background;
};

/** Sends the alert after the answer; a failed email is logged, never undoes the change. */
export const alertTeam = (deps: AlertDependencies, kind: AlertKind, member: StaffAccount) => {
  deps.background.run(`staff.alert.${kind}`, async () => {
    const owners = await deps.staff.listActiveOwners();
    for (const message of alertEmails(kind, member, owners)) await deps.mailer.send(message);
  });
};
