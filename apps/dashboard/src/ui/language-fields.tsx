'use client';

import type { I18nText, Locale } from '@uplink/contracts';
import { directionOf, LOCALE_NAMES, LOCALES } from '@uplink/i18n';
import { Field } from './field';
import { Input } from './input';

type LanguageFieldsProps = {
  readonly legend: string;
  /** The label of one field, given the language's own name. */
  readonly labelFor: (language: string) => string;
  readonly value: I18nText;
  readonly maxLength: number;
  /** Shown under the Kurdish field, which is the one that must be written. */
  readonly requiredError: string | undefined;
  readonly disabled?: boolean;
  readonly onChange: (locale: Locale, text: string) => void;
};

/** One text in Kurdish, Arabic and English. Each field is written in its own direction. */
export const LanguageFields = ({
  legend,
  labelFor,
  value,
  maxLength,
  requiredError,
  disabled = false,
  onChange,
}: LanguageFieldsProps) => (
  <fieldset className="flex flex-col gap-3">
    <legend className="mb-2 text-body-strong">{legend}</legend>
    {LOCALES.map((locale) => (
      <Field
        key={locale}
        label={labelFor(LOCALE_NAMES[locale])}
        {...(locale === 'ckb' && requiredError !== undefined && { error: requiredError })}
      >
        {(control) => (
          <Input
            {...control}
            lang={locale}
            dir={directionOf(locale)}
            value={value[locale] ?? ''}
            maxLength={maxLength}
            disabled={disabled}
            required={locale === 'ckb'}
            onChange={(event) => {
              onChange(locale, event.target.value);
            }}
          />
        )}
      </Field>
    ))}
  </fieldset>
);
