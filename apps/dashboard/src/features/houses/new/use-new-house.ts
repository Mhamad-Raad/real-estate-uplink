'use client';

import { type ListingWrite, listingWriteSchema, type StaffListing } from '@uplink/contracts';
import { useState } from 'react';
import { type DefaultValues, type FieldValues, useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { FormSlice } from '../editor/form/form-slice';
import { listingResolver } from '../editor/form/listing-resolver';
import { refusalReasonsOf } from '../editor/form/refusal';
import { detailsSlice } from '../editor/tabs/details-values';
import { locationSlice } from '../editor/tabs/location-values';
import { pricesSlice } from '../editor/tabs/prices-values';
import { translationsSlice } from '../editor/tabs/translations-values';
import {
  EMPTY_WRITE,
  NEW_DETAILS,
  NEW_LOCATION,
  NEW_PRICES,
  NEW_TRANSLATIONS,
} from './new-house-values';
import { type Stop, useAddingHouse } from './use-adding-house';

/** One part of the new house: the same fields and checks as its editor tab. */
const usePart = <Values extends FieldValues>(
  slice: FormSlice<Values>,
  defaultValues: DefaultValues<Values>,
) => {
  const { t } = useTranslation();
  return useForm<Values, unknown, ListingWrite>({
    resolver: listingResolver(EMPTY_WRITE, slice, t, { outside: 'ignored' }),
    defaultValues,
    mode: 'onTouched',
  });
};

/** Checks one part, shows its errors and moves the keyboard to the first of them. */
const passes = async <Values extends FieldValues>(
  form: UseFormReturn<Values, unknown, ListingWrite>,
) => {
  let isValid = false;
  await form.handleSubmit(() => {
    isValid = true;
  })();
  return isValid;
};

/** The four parts of the form: checking them all, and the house they make together. */
const useParts = () => {
  const details = usePart(detailsSlice, NEW_DETAILS);
  const prices = usePart(pricesSlice, NEW_PRICES);
  const location = usePart(locationSlice, NEW_LOCATION);
  const translations = usePart(translationsSlice, NEW_TRANSLATIONS);

  /** Last part first, so the keyboard ends on the topmost error. */
  const allPass = async () => {
    const checks = [
      await passes(translations),
      await passes(location),
      await passes(prices),
      await passes(details),
    ];
    return checks.every(Boolean);
  };

  const writeNow = () => {
    const priced = pricesSlice.toWrite(prices.getValues(), EMPTY_WRITE);
    const placed = locationSlice.toWrite(location.getValues(), priced);
    const worded = translationsSlice.toWrite(translations.getValues(), placed);
    return listingWriteSchema.safeParse(detailsSlice.toWrite(details.getValues(), worded));
  };

  return { forms: { details, prices, location, translations }, allPass, writeNow };
};

/**
 * Why the house was not added. `unknown`: it may have been. `checkFirst`: the same, and the user
 * should look for it before anything else.
 */
type Trouble = 'refused' | 'forbidden' | 'failed' | 'unknown' | 'checkFirst';

const troubleOf = (stop: Stop | undefined): Trouble | null => {
  if (stop === undefined) return null;
  if (stop.lost) return stop.lost.isCheckDue ? 'checkFirst' : 'unknown';
  return stop.trouble;
};

/** A new house on one page, sent as one draft. `onAdded` gets it once it is saved. */
export const useNewHouse = (onAdded: (house: StaffListing) => void) => {
  const { forms, allPass, writeNow } = useParts();
  const { submit, startOver, progress, stop } = useAddingHouse(onAdded);
  const [isWholeRefused, setIsWholeRefused] = useState(false);

  const read = async () => {
    setIsWholeRefused(false);
    if (!(await allPass())) return undefined;
    const whole = writeNow();
    setIsWholeRefused(!whole.success);
    return whole.data;
  };

  const states = Object.values(forms).map(({ formState }) => formState);
  return {
    ...forms,
    submit: () => submit(read),
    startOver,
    trouble: isWholeRefused ? 'refused' : troubleOf(stop),
    reasons: stop?.lost ? [] : refusalReasonsOf(stop?.error),
    isSaving: progress === 'saving',
    isAdded: progress === 'added',
    /** The house may be there as it was sent, so what is typed must stay the same. */
    isLocked: stop?.lost !== undefined,
    mayTryAgain: stop?.lost !== undefined && stop.mayTryAgain,
    isDirty: states.some(({ isDirty }) => isDirty),
    hasErrors: states.some(
      ({ submitCount, errors }) => submitCount > 0 && Object.keys(errors).length > 0,
    ),
  };
};
