'use client';

import { pickText, type StaffSubmission, type UpdateSubmissionRequest } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { codeOf } from '@/lib/listing-code';
import { useHouseByCode } from '@/lib/use-house-by-code';
import { useLocale } from '@/lib/use-locale';
import { Button, Field, Input } from '@/ui';
import { submissionUpdate } from './submission-status';

type ConvertFormProps = {
  readonly submission: StaffSubmission;
  readonly isSaving: boolean;
  readonly onSend: (request: UpdateSubmissionRequest) => void;
};

/** Converting links the house the submission became, by its code. */
export const ConvertForm = ({ submission, isSaving, onSend }: ConvertFormProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const [typed, setTyped] = useState('');
  const [showError, setShowError] = useState(false);
  const lookup = useHouseByCode(codeOf(typed));
  const note = () => {
    switch (lookup.status) {
      case 'looking':
        return { hint: t('dashboardSubmissions.lookingUp') };
      case 'found': {
        const title = pickText(lookup.house.title, locale);
        return { hint: t('dashboardSubmissions.foundHouse', { title }) };
      }
      case 'failed':
        return { error: t('dashboardSubmissions.failed') };
      case 'idle':
      case 'missing':
        return showError
          ? { error: t('dashboardSubmissions.houseNeeded') }
          : { hint: t('dashboardSubmissions.pickHouseHint') };
    }
  };
  const send = () => {
    switch (lookup.status) {
      case 'looking':
        return;
      case 'found':
        onSend(submissionUpdate(submission, { status: 'converted', listingId: lookup.house.id }));
        return;
      case 'failed':
        lookup.retry();
        return;
      case 'idle':
      case 'missing':
        setShowError(true);
    }
  };
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <Field label={t('dashboardSubmissions.pickHouse')} {...note()}>
        {(control) => (
          <Input
            {...control}
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setShowError(false);
            }}
          />
        )}
      </Field>
      <Button
        type="submit"
        isLoading={isSaving || lookup.status === 'looking'}
        className="self-start"
      >
        {lookup.status === 'failed' ? t('actions.retry') : t('dashboardSubmissions.confirmConvert')}
      </Button>
    </form>
  );
};
