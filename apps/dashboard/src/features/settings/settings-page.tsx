'use client';

import type { Scheme } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_OPTIONS, useThemeOptions } from '@/lib/preference-options';
import { usePreferences } from '@/lib/use-preferences';
import { ChoiceGroup, PageHeader } from '@/ui';
import { CompanySettings } from './company-settings';

export const SettingsPage = ({
  locale,
  theme,
}: {
  readonly locale: Locale;
  readonly theme: Scheme;
}) => {
  const { t } = useTranslation();
  const { changeLocale, changeTheme, saving, isSlow } = usePreferences();
  const themeOptions = useThemeOptions();
  // Every choice waits while any save runs; the loader shows only where the save is, once it is slow.
  const isBusy = saving !== undefined;
  return (
    <>
      <PageHeader title={t('dashboard.nav.settings')} />
      <div className="flex flex-col gap-12">
        <section
          aria-label={t('dashboardSettings.personal')}
          className="flex max-w-xl flex-col gap-8"
        >
          <ChoiceGroup
            label={t('language.label')}
            value={locale}
            options={LANGUAGE_OPTIONS}
            onChange={changeLocale}
            isBusy={isBusy}
            isSaving={saving === 'locale' && isSlow}
          />
          <ChoiceGroup
            label={t('appearance.label')}
            value={theme}
            options={themeOptions}
            onChange={changeTheme}
            isBusy={isBusy}
            isSaving={saving === 'theme' && isSlow}
          />
        </section>
        <CompanySettings />
      </div>
    </>
  );
};
