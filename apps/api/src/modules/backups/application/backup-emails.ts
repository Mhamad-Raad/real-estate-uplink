import { formatDateTime } from '@uplink/i18n';
import { createTranslator } from '@uplink/i18n/messages';
import type { MailMessage } from '../../../shared/kernel/mailer.ts';
import type { OpenProblems } from '../domain/backup-watch.ts';
import type { AlertRecipient } from './ports.ts';

const PROBLEM_KEYS = {
  failed: 'backupEmail.problems.failed',
  late: 'backupEmail.problems.late',
  changesNotSaved: 'backupEmail.problems.changesNotSaved',
} as const;

/** `server` is the dashboard's host, so staging and production are told apart. */
export const problemEmail = (
  problems: OpenProblems,
  lastGoodAt: Date | null,
  { email, locale }: AlertRecipient,
  server: string,
): MailMessage => {
  const { t } = createTranslator(locale);
  const lastGood =
    lastGoodAt === null
      ? t('backupEmail.neverGood')
      : t('backupEmail.lastGood', { time: formatDateTime(lastGoodAt, locale) });
  return {
    to: email,
    subject: t('backupEmail.problem.subject'),
    text: [
      [...problems.keys()].map((problem) => t(PROBLEM_KEYS[problem])).join('\n'),
      `${lastGood}\n${t('backupEmail.server', { server })}`,
      t('backupEmail.problem.next'),
    ].join('\n\n'),
  };
};

export const recoveredEmail = ({ email, locale }: AlertRecipient, server: string): MailMessage => {
  const { t } = createTranslator(locale);
  return {
    to: email,
    subject: t('backupEmail.recovered.subject'),
    text: `${t('backupEmail.recovered.body')}\n\n${t('backupEmail.server', { server })}`,
  };
};
