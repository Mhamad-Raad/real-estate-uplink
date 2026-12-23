'use client';

import { toNestErrors } from '@hookform/resolvers';
import { isUplinkApiError, useSaveListing } from '@uplink/api-client';
import { type ListingWrite, listingWriteSchema, type StaffListing } from '@uplink/contracts';
import { useEffect, useRef, useState } from 'react';
import {
  type DefaultValues,
  type FieldError,
  type FieldValues,
  type Resolver,
  useForm,
} from 'react-hook-form';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { toast } from '@/ui';
import { issueMessage } from './issue-message';
import { writeOf } from './listing-write';

/** How one editor tab reads and writes its part of the house. */
export type FormSlice<Values extends FieldValues> = {
  /** The parts of the house this tab edits, as paths in `ListingWrite` (`facts`, `title`). */
  readonly fields: readonly string[];
  readonly toValues: (listing: StaffListing) => DefaultValues<Values>;
  /** The whole house as it would be saved; text that is not a number comes back as NaN. */
  readonly toWrite: (values: Values, base: ListingWrite) => ListingWrite;
};

/** Reads the house again; resolves with the fresh house, or undefined when that failed. */
export type Reload = () => Promise<StaffListing | undefined>;

/** What went wrong with the last save, if anything the fields do not show. */
export type SaveTrouble = 'conflict' | 'failed' | null;

const isInSlice = (name: string, fields: readonly string[]) =>
  fields.some((field) => name === field || name.startsWith(`${field}.`));

/** Checks the whole house with the contract schema and puts each broken rule on its field. */
const listingResolver =
  <Values extends FieldValues>(
    listing: StaffListing,
    slice: FormSlice<Values>,
    t: TFunction,
  ): Resolver<Values, unknown, ListingWrite> =>
  (values, _context, options) => {
    // The input in each issue tells an empty field from one that is not a number.
    const result = listingWriteSchema.safeParse(slice.toWrite(values, writeOf(listing)), {
      reportInput: true,
    });
    if (result.success) return { values: result.data, errors: {} };
    const errors: Record<string, FieldError> = {};
    for (const issue of result.error.issues) {
      const name = issue.path.map(String).join('.');
      // A rule broken outside this tab still stops the save; the bar names it.
      const key = isInSlice(name, slice.fields) ? name : 'root.outside';
      errors[key] ??= {
        type: issue.code,
        message:
          key === 'root.outside' ? t('dashboardHouses.save.invalid') : issueMessage(issue, t),
      };
    }
    return { values: {}, errors: toNestErrors(errors, options) };
  };

/**
 * One tab's form. It checks the whole house with the contract schema, the same one the API uses,
 * and shows each broken rule on its own field in the screen's language. A save sends the version
 * it read; when someone saved first, the tab says so instead of overwriting their work.
 */
export const useListingForm = <Values extends FieldValues>(
  listing: StaffListing,
  slice: FormSlice<Values>,
  onReload: Reload,
) => {
  const { t } = useTranslation();
  const save = useSaveListing(listing.id);
  const [trouble, setTrouble] = useState<SaveTrouble>(null);

  const resolver = listingResolver(listing, slice, t);

  const form = useForm<Values, unknown, ListingWrite>({
    resolver,
    defaultValues: slice.toValues(listing),
    mode: 'onTouched',
  });

  // A newer version from elsewhere updates the fields nobody is editing; edits in progress stay.
  const { reset } = form;
  const toValues = useRef(slice.toValues);
  useEffect(() => {
    reset(toValues.current(listing), { keepDirtyValues: true });
  }, [reset, listing]);

  const reload = async () => {
    const fresh = await onReload();
    if (fresh === undefined) return;
    setTrouble(null);
    reset(slice.toValues(fresh));
  };

  const submit = form.handleSubmit((write) => {
    setTrouble(null);
    save.mutate(
      { version: listing.version, listing: write },
      {
        onSuccess: (saved) => {
          reset(slice.toValues(saved));
          toast.success(t('dashboardHouses.save.saved'));
        },
        onError: (error) => {
          setTrouble(
            isUplinkApiError(error) && error.code === 'VERSION_CONFLICT' ? 'conflict' : 'failed',
          );
        },
      },
    );
  });

  return { form, submit, reload, isSaving: save.isPending, trouble };
};
