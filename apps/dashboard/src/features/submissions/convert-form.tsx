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
  const { house, isLooking } = useHouseByCode(codeOf(typed));
  const hint = () => {
    if (isLooking) return t('dashboardSubmissions.lookingUp');
    if (house)
      return t('dashboardSubmissions.foundHouse', { title: pickText(house.title, locale) });
    return t('dashboardSubmissions.pickHouseHint');
  };
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!house) {
          setShowError(true);
          return;
        }
        onSend(submissionUpdate(submission, { status: 'converted', listingId: house.id }));
      }}
    >
      <Field
        label={t('dashboardSubmissions.pickHouse')}
        {...(showError && !house
          ? { error: t('dashboardSubmissions.houseNeeded') }
          : { hint: hint() })}
      >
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
      <Button type="submit" isLoading={isSaving} className="self-start">
        {t('dashboardSubmissions.confirmConvert')}
      </Button>
    </form>
  );
};
