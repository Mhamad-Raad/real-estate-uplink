'use client';

import { toNestErrors } from '@hookform/resolvers';
import { isUplinkApiError, useSaveListing } from '@uplink/api-client';
import { type ListingWrite, listingWriteSchema, type StaffListing } from '@uplink/contracts';
import { useEffect, useState } from 'react';
import {
  type DefaultValues,
  type FieldError,
  type FieldValues,
  type Resolver,
  useForm,
  type UseFormReset,
  type UseFormReturn,
} from 'react-hook-form';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { toast } from '@/ui';
import { tabOfField } from './field-tab';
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
export type SaveTrouble = 'conflict' | 'refused' | 'failed' | null;

/** Words for a failed save: a conflict needs a reload, a refused house needs a fix, else try again. */
export const saveTroubleOf = (error: unknown): SaveTrouble => {
  if (!isUplinkApiError(error)) return 'failed';
  if (error.code === 'VERSION_CONFLICT') return 'conflict';
  return error.code === 'VALIDATION_FAILED' ? 'refused' : 'failed';
};

const isInSlice = (name: string, fields: readonly string[]) =>
  fields.some((field) => name === field || name.startsWith(`${field}.`));

const outsideMessage = (field: PropertyKey | undefined, t: TFunction) => {
  const tab = tabOfField(field);
  return tab === undefined
    ? t('dashboardHouses.save.invalid')
    : t('dashboardHouses.save.otherTab', { tab: t(`dashboardHouses.tabs.${tab}`) });
};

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
        message: key === 'root.outside' ? outsideMessage(issue.path[0], t) : issueMessage(issue, t),
      };
    }
    return { values: {}, errors: toNestErrors(errors, options) };
  };

const sameValues = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The tab's fields, checked as part of the whole house. */
const useHouseForm = <Values extends FieldValues>(
  listing: StaffListing,
  slice: FormSlice<Values>,
  t: TFunction,
) =>
  useForm<Values, unknown, ListingWrite>({
    resolver: listingResolver(listing, slice, t),
    defaultValues: slice.toValues(listing),
    mode: 'onTouched',
  });

const isGroup = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * `saved` with each single field that differs between `sent` and `now` taken from `now`. An amount the
 * save left out, as it did not fit the choice sent, stays too: the choice may have changed back since.
 */
const withLaterEdits = (saved: unknown, sent: unknown, now: unknown): unknown => {
  if (isGroup(saved) && isGroup(sent) && isGroup(now)) {
    return Object.fromEntries(
      Object.keys({ ...saved, ...now }).map((name) => [
        name,
        withLaterEdits(saved[name], sent[name], now[name]),
      ]),
    );
  }
  return sameValues(sent, now) && saved !== '' ? saved : now;
};

/** Starts over from the saved house, and puts back the fields typed again after `sent` left. */
const startFromSaved = <Values extends FieldValues>(
  form: Pick<UseFormReturn<Values, unknown, ListingWrite>, 'getValues' | 'reset'>,
  sent: Values,
  start: () => void,
) => {
  const now = structuredClone(form.getValues());
  start();
  if (sameValues(sent, now)) return;
  const edited = withLaterEdits(form.getValues(), sent, now) as Values;
  form.reset(edited, { keepDefaultValues: true });
};

/**
 * This tab's fields on top of a newer house, which carries the other tabs' changes. Undefined when
 * this tab's part changed there too (a real conflict) or the result breaks a rule.
 */
const writeOnto = <Values extends FieldValues>(
  { from, fresh }: { readonly from: StaffListing; readonly fresh: StaffListing | undefined },
  slice: FormSlice<Values>,
  values: Values,
): ListingWrite | undefined => {
  if (!fresh || !sameValues(slice.toValues(from), slice.toValues(fresh))) return undefined;
  const result = listingWriteSchema.safeParse(slice.toWrite(values, writeOf(fresh)));
  return result.success ? result.data : undefined;
};

/**
 * The house the fields were read from; its version is what a save sends. A newer house from
 * elsewhere is taken when nothing is being edited, or when this tab's part did not change (another
 * tab's save). If someone changed this tab's part, saving would overwrite it, so the tab warns.
 */
const useBaseHouse = <Values extends FieldValues>(
  listing: StaffListing,
  slice: FormSlice<Values>,
  {
    isDirty,
    isSaving,
    reset,
  }: {
    readonly isDirty: boolean;
    readonly isSaving: boolean;
    readonly reset: UseFormReset<Values>;
  },
) => {
  const [base, setBase] = useState(listing);
  const [trouble, setTrouble] = useState<SaveTrouble>(null);
  // While a save runs, its own result reaches the cache before the save settles; wait for it.
  if (listing.version !== base.version && !isSaving) {
    if (!isDirty || sameValues(slice.toValues(base), slice.toValues(listing))) {
      setBase(listing);
      if (trouble === 'conflict') setTrouble(null);
    } else if (trouble !== 'conflict') {
      setTrouble('conflict');
    }
  }
  const { toValues } = slice;
  useEffect(() => {
    if (!isDirty) reset(toValues(base));
  }, [base, isDirty, reset, toValues]);
  const startFrom = (house: StaffListing) => {
    setBase(house);
    setTrouble(null);
    reset(toValues(house));
  };
  return { base, setBase, trouble, setTrouble, startFrom };
};

/**
 * One tab's form. It checks the whole house with the contract schema, the same one the API uses,
 * and shows each broken rule on its own field in the screen's language. A save sends the version
 * the fields were read from; when someone saved first, the tab says so instead of overwriting.
 * If this tab's part is the same in their version (another tab's save, or a save that crossed a
 * refetch), it saves this tab's fields once more onto their house instead. What is typed while a
 * save runs stays, as a new change on top of the saved house.
 */
export const useListingForm = <Values extends FieldValues>(
  listing: StaffListing,
  slice: FormSlice<Values>,
  onReload: Reload,
) => {
  const { t } = useTranslation();
  const save = useSaveListing(listing.id);
  const form = useHouseForm(listing, slice, t);
  const { base, setBase, trouble, setTrouble, startFrom } = useBaseHouse(listing, slice, {
    isDirty: form.formState.isDirty,
    isSaving: save.isPending,
    reset: form.reset,
  });

  const reload = () =>
    onReload().then((fresh) => {
      if (fresh !== undefined) startFrom(fresh);
    });

  const send = (write: ListingWrite, from: StaffListing, isRetry: boolean) => {
    const sent = structuredClone(form.getValues());
    save.mutate(
      { version: from.version, listing: write },
      {
        onSuccess: (saved) => {
          startFromSaved(form, sent, () => {
            startFrom(saved);
          });
          toast.success(t('dashboardHouses.save.saved'));
        },
        onError: (error) => {
          const next = saveTroubleOf(error);
          setTrouble(next);
          if (next !== 'conflict' || isRetry) return;
          void onReload().then((fresh) => {
            const rebuilt = writeOnto({ from, fresh }, slice, form.getValues());
            if (fresh === undefined || rebuilt === undefined) return;
            setBase(fresh);
            setTrouble(null);
            send(rebuilt, fresh, true);
          });
        },
      },
    );
  };

  const submit = form.handleSubmit((write) => {
    setTrouble(null);
    send(write, base, false);
  });

  return { form, submit, reload, isSaving: save.isPending, trouble };
};
