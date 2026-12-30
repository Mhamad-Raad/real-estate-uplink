import { toNestErrors } from '@hookform/resolvers';
import { type ListingWrite, listingWriteSchema } from '@uplink/contracts';
import type { TFunction } from 'i18next';
import type { FieldError, FieldValues, Resolver } from 'react-hook-form';
import type { FormSlice } from './form-slice';
import { tabOfField } from './field-tab';
import { issueMessage } from './issue-message';

const isInSlice = (name: string, fields: readonly string[]) =>
  fields.some((field) => name === field || name.startsWith(`${field}.`));

const outsideMessage = (field: PropertyKey | undefined, t: TFunction) => {
  const tab = tabOfField(field);
  return tab === undefined
    ? t('dashboardHouses.save.invalid')
    : t('dashboardHouses.save.otherTab', { tab: t(`dashboardHouses.tabs.${tab}`) });
};

type Options = {
  /**
   * `named`: a rule broken outside this part still stops the save, and the bar names its tab.
   * `ignored`: the other parts are on the same page and check themselves.
   */
  readonly outside: 'named' | 'ignored';
};

/** Checks the whole house with the contract schema and puts each broken rule on its field. */
export const listingResolver =
  <Values extends FieldValues>(
    base: ListingWrite,
    slice: FormSlice<Values>,
    t: TFunction,
    { outside }: Options,
  ): Resolver<Values, unknown, ListingWrite> =>
  (values, _context, options) => {
    const write = slice.toWrite(values, base);
    // The input in each issue tells an empty field from one that is not a number.
    const result = listingWriteSchema.safeParse(write, { reportInput: true });
    if (result.success) return { values: result.data, errors: {} };
    const errors: Record<string, FieldError> = {};
    for (const issue of result.error.issues) {
      const name = issue.path.map(String).join('.');
      const isInside = isInSlice(name, slice.fields);
      if (!isInside && outside === 'ignored') continue;
      errors[isInside ? name : 'root.outside'] ??= {
        type: issue.code,
        message: isInside ? issueMessage(issue, t) : outsideMessage(issue.path[0], t),
      };
    }
    if (Object.keys(errors).length === 0) return { values: write, errors: {} };
    return { values: {}, errors: toNestErrors(errors, options) };
  };
