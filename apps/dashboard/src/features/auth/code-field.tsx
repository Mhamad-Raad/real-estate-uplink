'use client';

import type { UseFormRegisterReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Field, Input } from '@/ui';
import { useFieldError } from './field-error';
import { CODE_LENGTH, cleanCode, type FieldErrorKey } from './sign-in-forms';

/** The six-digit code from the authenticator app. Focused first unless the step says otherwise. */
export const CodeField = ({
  field,
  error,
  autoFocus = true,
}: {
  readonly field: UseFormRegisterReturn<'code'>;
  readonly error: FieldErrorKey | undefined;
  readonly autoFocus?: boolean;
}) => {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  return (
    <Field
      label={t('dashboardAuth.code')}
      {...(error !== undefined && { error: fieldError(error) })}
    >
      {(props) => (
        <Input
          {...props}
          {...field}
          onChange={(event) => {
            // Arabic-Indic and Persian digits become 0–9 as they are typed or pasted.
            event.target.value = cleanCode(event.target.value);
            void field.onChange(event);
          }}
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          // Room for pasted spaces and dashes, which the field drops.
          maxLength={CODE_LENGTH * 3}
          autoFocus={autoFocus}
          className="text-center font-mono text-title-2 tracking-[0.3em]"
        />
      )}
    </Field>
  );
};
