'use client';

import { useStaffListings } from '@uplink/api-client';
import {
  listingCodeSchema,
  pickText,
  type StaffSubmission,
  type UpdateSubmissionRequest,
} from '@uplink/contracts';
import { toLatinDigits } from '@uplink/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/use-locale';
import { Button, Field, Input } from '@/ui';
import { submissionUpdate } from './submission-status';

type ConvertFormProps = {
  readonly submission: StaffSubmission;
  readonly isSaving: boolean;
  readonly onSend: (request: UpdateSubmissionRequest) => void;
};

/** "upl 12", "UPL-0012" and "UPL-٠٠١٢" all mean the same house. */
export const codeOf = (typed: string) => {
  const compact = toLatinDigits(typed)
    .trim()
    .toUpperCase()
    .replace(/^UPL[\s-]*/, '');
  if (!/^\d{1,6}$/.test(compact)) return undefined;
  const code = `UPL-${compact.padStart(4, '0')}`;
  return listingCodeSchema.safeParse(code).success ? code : undefined;
};

const NO_SEARCH = {};

/**
 * Finds the house by its exact code; a search may also match other houses. Until a code is
 * complete it reads the first page of houses, which the Houses page has cached already.
 */
const useHouse = (code: string | undefined) => {
  const listings = useStaffListings(code === undefined ? NO_SEARCH : { q: code });
  const house = listings.data?.pages
    .flatMap(({ items }) => items)
    .find((item) => item.code === code);
  return { house, isLooking: code !== undefined && listings.isPending };
};

/** Converting links the house the submission became, by its code. */
export const ConvertForm = ({ submission, isSaving, onSend }: ConvertFormProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const [typed, setTyped] = useState('');
  const [showError, setShowError] = useState(false);
  const { house, isLooking } = useHouse(codeOf(typed));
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
