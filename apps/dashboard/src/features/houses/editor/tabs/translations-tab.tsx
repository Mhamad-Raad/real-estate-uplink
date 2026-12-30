'use client';

import type { Locale, StaffListing } from '@uplink/contracts';
import { directionOf, LOCALES } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { ListingFormFrame } from '../form/editor-form';
import { TextField } from '../form/fields';
import { type Reload, useListingForm } from '../form/use-listing-form';
import { type TranslationsValues, translationsSlice } from './translations-values';

type Form = ReturnType<typeof useListingForm<TranslationsValues>>['form'];

/** One language's column: each field is written and read in that language's direction. */
const LanguageColumn = ({ form, locale }: { readonly form: Form; readonly locale: Locale }) => {
  const { t } = useTranslation();
  const language = t(`dashboardHouses.translations.languages.${locale}`);
  const text = { lang: locale, dir: directionOf(locale) } as const;
  return (
    <section
      aria-label={language}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5"
    >
      <h2 className="text-title-3">{language}</h2>
      <TextField<TranslationsValues>
        form={form}
        name={`title.${locale}`}
        label={t('dashboardHouses.translations.title')}
        {...text}
      />
      <TextField<TranslationsValues>
        form={form}
        name={`description.${locale}`}
        label={t('dashboardHouses.translations.description')}
        multiline
        {...text}
      />
      <TextField<TranslationsValues>
        form={form}
        name={`address.${locale}`}
        label={t('dashboardHouses.translations.address')}
        {...text}
      />
    </section>
  );
};

/** Title, description and address, a column per language. */
export const TranslationsFields = ({ form }: { readonly form: Form }) => {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-body text-text-2">{t('dashboardHouses.translations.hint')}</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {LOCALES.map((locale) => (
          <LanguageColumn key={locale} form={form} locale={locale} />
        ))}
      </div>
    </>
  );
};

export const TranslationsTab = ({
  listing,
  onReload,
}: {
  readonly listing: StaffListing;
  readonly onReload: Reload;
}) => {
  const { t } = useTranslation();
  const state = useListingForm(listing, translationsSlice, onReload);
  return (
    <ListingFormFrame state={state} label={t('dashboardHouses.translations.heading')}>
      <TranslationsFields form={state.form} />
    </ListingFormFrame>
  );
};
