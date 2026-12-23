'use client';

import type { ListingWrite } from '@uplink/contracts';
import type { HTMLAttributes } from 'react';
import { Controller, type FieldValues, get, type Path, type UseFormReturn } from 'react-hook-form';
import { Field, Input, Select, Switch, Textarea } from '@/ui';

type Form<Values extends FieldValues> = UseFormReturn<Values, unknown, ListingWrite>;

type Base<Values extends FieldValues> = {
  readonly form: Form<Values>;
  readonly name: Path<Values>;
  readonly label: string;
  readonly hint?: string;
};

const errorOf = <Values extends FieldValues>(form: Form<Values>, name: Path<Values>) => {
  const error: unknown = get(form.formState.errors, name);
  if (typeof error !== 'object' || error === null || !('message' in error)) return undefined;
  return typeof error.message === 'string' ? error.message : undefined;
};

const noteProps = (hint: string | undefined, error: string | undefined) => ({
  ...(hint !== undefined && { hint }),
  ...(error !== undefined && { error }),
});

type TextFieldProps<Values extends FieldValues> = Base<Values> & {
  readonly multiline?: boolean;
  readonly inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  /** Numbers, phone numbers and codes stay left to right in every language. */
  readonly dir?: 'ltr' | 'rtl';
  readonly lang?: string;
  readonly autoComplete?: string;
};

export const TextField = <Values extends FieldValues>({
  form,
  name,
  label,
  hint,
  multiline = false,
  inputMode,
  dir,
  lang,
  autoComplete = 'off',
}: TextFieldProps<Values>) => {
  const error = errorOf(form, name);
  const extra = {
    ...(dir !== undefined && { dir }),
    ...(lang !== undefined && { lang }),
  };
  return (
    <Field label={label} {...noteProps(hint, error)}>
      {(control) =>
        multiline ? (
          <Textarea {...control} {...extra} {...form.register(name)} />
        ) : (
          <Input
            {...control}
            {...extra}
            {...(inputMode !== undefined && { inputMode })}
            autoComplete={autoComplete}
            {...form.register(name)}
          />
        )
      }
    </Field>
  );
};

type SelectFieldProps<Values extends FieldValues, Option extends string> = Base<Values> & {
  readonly options: readonly { readonly value: Option; readonly label: string }[];
  readonly placeholder: string;
};

export const SelectField = <Values extends FieldValues, Option extends string>({
  form,
  name,
  label,
  hint,
  options,
  placeholder,
}: SelectFieldProps<Values, Option>) => {
  const error = errorOf(form, name);
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Field label={label} {...noteProps(hint, error)}>
          {(control) => (
            <Select
              {...control}
              options={options}
              placeholder={placeholder}
              value={options.find((option) => option.value === field.value)?.value ?? ''}
              onValueChange={field.onChange}
            />
          )}
        </Field>
      )}
    />
  );
};

export const SwitchField = <Values extends FieldValues>({
  form,
  name,
  label,
}: Omit<Base<Values>, 'hint'>) => (
  <Controller
    control={form.control}
    name={name}
    render={({ field }) => (
      <Switch label={label} checked={field.value === true} onCheckedChange={field.onChange} />
    )}
  />
);
