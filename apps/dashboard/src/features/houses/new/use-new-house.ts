'use client';

import { useCreateListing, useSaveAddedListing } from '@uplink/api-client';
import { type ListingWrite, listingWriteSchema, type StaffListing } from '@uplink/contracts';
import { useRef, useState } from 'react';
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
import { createNewHouseSender, type NewHouseTrouble } from './send-new-house';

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

type Failure = { readonly trouble: NewHouseTrouble; readonly error?: unknown };

/** A new house on one page, sent as one draft. `onAdded` gets it once it is saved. */
export const useNewHouse = (onAdded: (house: StaffListing) => void) => {
  const { mutateAsync: create } = useCreateListing();
  const { mutateAsync: save } = useSaveAddedListing();
  const [send] = useState(() => createNewHouseSender({ create, save }));
  const [progress, setProgress] = useState<'editing' | 'saving' | 'added'>('editing');
  const [failure, setFailure] = useState<Failure>();
  // A second press can come before the page is drawn again, so the state alone does not stop it.
  const isBusy = useRef(false);
  const { forms, allPass, writeNow } = useParts();

  const sendNow = async () => {
    setFailure(undefined);
    if (!(await allPass())) return false;
    const whole = writeNow();
    if (!whole.success) {
      setFailure({ trouble: 'refused' });
      return false;
    }
    setProgress('saving');
    const result = await send(whole.data);
    setProgress(result.kind === 'added' ? 'added' : 'editing');
    if (result.kind === 'added') onAdded(result.house);
    else setFailure(result);
    return result.kind === 'added';
  };

  const submit = async () => {
    if (isBusy.current) return;
    isBusy.current = true;
    let isAdded = false;
    try {
      isAdded = await sendNow();
    } finally {
      // Once added, the page is on its way to the editor: nothing more to send.
      isBusy.current = isAdded;
    }
  };

  const states = Object.values(forms).map(({ formState }) => formState);
  return {
    ...forms,
    submit,
    trouble: failure?.trouble ?? null,
    reasons: refusalReasonsOf(failure?.error),
    isSaving: progress === 'saving',
    isAdded: progress === 'added',
    isDirty: states.some(({ isDirty }) => isDirty),
    hasErrors: states.some(
      ({ submitCount, errors }) => submitCount > 0 && Object.keys(errors).length > 0,
    ),
  };
};
