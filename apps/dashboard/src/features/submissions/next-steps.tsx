'use client';

import {
  nextSubmissionStatuses,
  type StaffSubmission,
  SUBMISSION_LIMITS,
  type SubmissionStatus,
  type UpdateSubmissionRequest,
} from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsSampleSection } from '@/lib/sample-sections';
import { useReportChanges } from '@/lib/use-report-changes';
import { Button, Field, Input } from '@/ui';
import { ConvertForm } from './convert-form';
import { submissionUpdate } from './submission-status';

type NextStepsProps = {
  readonly submission: StaffSubmission;
  readonly isSaving: boolean;
  readonly onSend: (request: UpdateSubmissionRequest) => void;
  /** Told whether something typed is not saved yet; must be stable. */
  readonly onChanged: (hasChanges: boolean) => void;
};

const STEP_WORD = {
  new: 'toContacted', // never a next step; present so every status has a word
  contacted: 'toContacted',
  visit_planned: 'toVisit',
  converted: 'toConverted',
  rejected: 'toRejected',
} as const satisfies Record<SubmissionStatus, string>;

const RejectForm = ({ submission, isSaving, onSend, onChanged }: NextStepsProps) => {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  useReportChanges(reason.trim() !== '', onChanged);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const rejectReason = reason.trim();
        if (rejectReason === '') {
          setError(t('dashboardSubmissions.reasonNeeded'));
          return;
        }
        onSend(submissionUpdate(submission, { status: 'rejected', rejectReason }));
      }}
    >
      <Field
        label={t('dashboardSubmissions.rejectReason')}
        {...(error === undefined ? { hint: t('dashboardSubmissions.rejectHint') } : { error })}
      >
        {(control) => (
          // One line: the contract keeps the reason to a single line.
          <Input
            {...control}
            dir="auto"
            maxLength={SUBMISSION_LIMITS.rejectReason}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError(undefined);
            }}
          />
        )}
      </Field>
      <Button type="submit" variant="danger" isLoading={isSaving} className="self-start">
        {t('dashboardSubmissions.confirmReject')}
      </Button>
    </form>
  );
};

/** The steps a submission can take from here. Rejecting asks why; converting asks which house. */
export const NextSteps = (props: NextStepsProps) => {
  const { t } = useTranslation();
  const { submission, isSaving, onSend } = props;
  const [form, setForm] = useState<'converted' | 'rejected'>();
  // Its houses are real then, and a sample submission cannot become one.
  const isConvertOff = useIsSampleSection('submissions');
  const steps = nextSubmissionStatuses(submission.status);
  if (steps.length === 0) {
    return (
      <p className="rounded-input bg-surface-2 p-3 text-body text-text-2">
        {submission.status === 'rejected' && submission.rejectReason !== undefined
          ? t('dashboardSubmissions.rejectedBecause', { reason: submission.rejectReason })
          : t('dashboardSubmissions.done')}
      </p>
    );
  }
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-body-strong">{t('dashboardSubmissions.nextStep')}</h3>
      <div className="flex flex-wrap gap-2">
        {steps.map((status) => (
          <Button
            key={status}
            variant={status === 'rejected' ? 'secondary' : 'primary'}
            aria-expanded={
              status === 'converted' || status === 'rejected' ? form === status : undefined
            }
            disabled={status === 'converted' && isConvertOff}
            isLoading={isSaving && form === undefined}
            onClick={() => {
              if (status === 'converted' || status === 'rejected') setForm(status);
              else onSend(submissionUpdate(submission, { status }));
            }}
          >
            {t(`dashboardSubmissions.${STEP_WORD[status]}`)}
          </Button>
        ))}
      </div>
      {form === 'converted' && (
        <ConvertForm submission={submission} isSaving={isSaving} onSend={onSend} />
      )}
      {form === 'rejected' && <RejectForm {...props} />}
    </section>
  );
};
