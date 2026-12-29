'use client';

import { useStaffSubmission, useUpdateSubmission } from '@uplink/api-client';
import type { StaffSubmission, UpdateSubmissionRequest } from '@uplink/contracts';
import {
  formatArea,
  formatDate,
  formatMoney,
  formatNumber,
  formatPhone,
  LOCALE_NAMES,
} from '@uplink/i18n';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAreaNames, useMembers } from '@/lib/directory';
import { useCan } from '@/lib/staff-role';
import { useLocale } from '@/lib/use-locale';
import { writeErrorOf } from '@/lib/write-error';
import { AssigneeSelect, Badge, ErrorState, LoadingRows, toast } from '@/ui';
import { NextSteps } from './next-steps';
import { STATUS_TONE, submissionUpdate } from './submission-status';

const Fact = ({ label, children }: { readonly label: string; readonly children: ReactNode }) => (
  <div className="flex flex-col gap-0.5">
    <dt className="text-caption text-text-3">{label}</dt>
    <dd className="text-body">{children}</dd>
  </div>
);

const Facts = ({ submission }: { readonly submission: StaffSubmission }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const areaName = useAreaNames();
  return (
    <dl className="grid grid-cols-2 gap-4">
      <Fact label={t('dashboardSubmissions.owner')}>
        <span dir="auto">{submission.ownerName}</span>
      </Fact>
      <Fact label={t('dashboardSubmissions.phone')}>
        <a
          href={`tel:${submission.ownerPhone}`}
          className="text-accent underline-offset-4 hover:underline"
        >
          {formatPhone(submission.ownerPhone)}
        </a>
      </Fact>
      <Fact label={t('dashboardSubmissions.area')}>{areaName(submission.areaId)}</Fact>
      <Fact label={t('dashboardSubmissions.type')}>{t(`types.${submission.propertyType}`)}</Fact>
      <Fact label={t('dashboardSubmissions.deal')}>
        {t(submission.deal === 'sale' ? 'deal.buy' : 'deal.rent')}
      </Fact>
      <Fact label={t('dashboardSubmissions.askingPrice')}>
        {formatMoney(submission.askingPrice, locale)}
      </Fact>
      {submission.bedrooms !== undefined && (
        <Fact label={t('dashboardSubmissions.bedrooms')}>{formatNumber(submission.bedrooms)}</Fact>
      )}
      {submission.sizeM2 !== undefined && (
        <Fact label={t('dashboardSubmissions.size')}>{formatArea(submission.sizeM2, locale)}</Fact>
      )}
      <Fact label={t('dashboardSubmissions.language')}>
        <span lang={submission.locale}>{LOCALE_NAMES[submission.locale]}</span>
      </Fact>
      <Fact label={t('dashboardSubmissions.received')}>
        {formatDate(new Date(submission.createdAt), locale)}
      </Fact>
    </dl>
  );
};

/** Sends one change with the version read; a conflict reloads the submission and says so. */
const useUpdate = (submission: StaffSubmission, refetch: () => unknown) => {
  const { t } = useTranslation();
  const update = useUpdateSubmission(submission.id);
  const send = (request: UpdateSubmissionRequest) => {
    update.mutate(request, {
      onSuccess: () => toast.success(t('dashboardSubmissions.saved')),
      onError: (error) => {
        const kind = writeErrorOf(error);
        toast.error(
          t(kind === 'conflict' ? 'dashboardSubmissions.conflict' : 'dashboardSubmissions.failed'),
        );
        if (kind === 'conflict') void refetch();
      },
    });
  };
  return { send, isPending: update.isPending };
};

const Loaded = ({
  submission,
  refetch,
}: {
  readonly submission: StaffSubmission;
  readonly refetch: () => unknown;
}) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const canEdit = useCan('handleInbox');
  const { choicesFor, nameOf } = useMembers();
  const { send, isPending } = useUpdate(submission, refetch);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[submission.status]}>
          {t(`dashboardSubmissions.statuses.${submission.status}`)}
        </Badge>
        <span className="text-caption text-text-3">
          {submission.photos.length === 0
            ? t('dashboardSubmissions.noPhotos')
            : t('dashboardSubmissions.photos', { count: submission.photos.length })}
        </span>
      </div>
      <Facts submission={submission} />
      {submission.notes !== undefined && (
        <section className="flex flex-col gap-1">
          <h3 className="text-caption text-text-3">{t('dashboardSubmissions.notes')}</h3>
          <p dir="auto" className="text-body whitespace-pre-line">
            {submission.notes}
          </p>
        </section>
      )}
      <p className="text-caption text-text-3">
        {t('dashboardSubmissions.consent', {
          date: formatDate(new Date(submission.consentAt), locale),
        })}
      </p>
      {canEdit ? (
        // One change at a time: each one needs the version the last one returned.
        <fieldset disabled={isPending} className="flex min-w-0 flex-col gap-6">
          <AssigneeSelect
            label={t('dashboardSubmissions.assignee')}
            nobody={t('dashboardSubmissions.nobody')}
            members={choicesFor(submission.assignedTo)}
            value={submission.assignedTo}
            onChange={(assignedTo) => {
              send(submissionUpdate(submission, { assignedTo }));
            }}
          />
          <NextSteps submission={submission} isSaving={isPending} onSend={send} />
        </fieldset>
      ) : (
        <>
          <Fact label={t('dashboardSubmissions.assignee')}>
            {nameOf(submission.assignedTo) ?? t('dashboardSubmissions.nobody')}
          </Fact>
          <p role="note" className="rounded-input bg-surface-2 p-3 text-body text-text-2">
            {t('dashboardSubmissions.readOnly')}
          </p>
        </>
      )}
    </div>
  );
};

/** One submission with everything the owner told us, and its next step. */
export const SubmissionDetail = ({ id }: { readonly id: string }) => {
  const submission = useStaffSubmission(id);
  if (submission.isPending) return <LoadingRows rows={8} />;
  if (submission.data === undefined)
    return <ErrorState onRetry={() => void submission.refetch()} />;
  return <Loaded submission={submission.data} refetch={submission.refetch} />;
};
