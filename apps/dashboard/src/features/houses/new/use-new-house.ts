'use client';

import { createIdempotencyKey, useCreateListing } from '@uplink/api-client';
import { type ListingWrite, listingWriteSchema, type StaffListing } from '@uplink/contracts';
import { useRef, useState } from 'react';
import { type DefaultValues, type FieldValues, useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { FormSlice } from '../editor/form/form-slice';
import { listingResolver } from '../editor/form/listing-resolver';
import { refusalReasonsOf, type SaveTrouble, saveTroubleOf } from '../editor/form/refusal';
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

/**
 * The key for this house: a retry of the same house keeps it, so a lost answer never adds it
 * twice; a changed house is another request and gets a new one.
 */
const useCreateKey = () => {
  const last = useRef<{ readonly sent: string; readonly key: string }>(undefined);
  return (write: ListingWrite) => {
    const sent = JSON.stringify(write);
    if (last.current?.sent !== sent) last.current = { sent, key: createIdempotencyKey() };
    return last.current.key;
  };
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

/** A new house on one page, sent as one draft. `onAdded` gets it once it is saved. */
export const useNewHouse = (onAdded: (house: StaffListing) => void) => {
  const create = useCreateListing();
  const keyFor = useCreateKey();
  const [trouble, setTrouble] = useState<SaveTrouble>(null);
  const { forms, allPass, writeNow } = useParts();

  const submit = async () => {
    if (create.isPending || create.isSuccess) return;
    setTrouble(null);
    if (!(await allPass())) return;
    const whole = writeNow();
    if (!whole.success) {
      setTrouble('refused');
      return;
    }
    const listing = whole.data;
    create.mutate(
      { listing, idempotencyKey: keyFor(listing) },
      {
        onSuccess: onAdded,
        onError: (error) => {
          setTrouble(saveTroubleOf(error));
        },
      },
    );
  };

  const states = Object.values(forms).map(({ formState }) => formState);
  return {
    ...forms,
    submit,
    trouble,
    reasons: refusalReasonsOf(create.error),
    isSaving: create.isPending,
    isAdded: create.isSuccess,
    isDirty: states.some(({ isDirty }) => isDirty),
    hasErrors: states.some(
      ({ submitCount, errors }) => submitCount > 0 && Object.keys(errors).length > 0,
    ),
  };
};
