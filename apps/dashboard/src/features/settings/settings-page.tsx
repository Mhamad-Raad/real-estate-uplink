'use client';

import type { Scheme } from '@uplink/design-tokens';
import { LOCALE_NAMES, LOCALES, type Locale } from '@uplink/i18n';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { THEMES } from '@/lib/preferences';
import { usePreferences } from '@/lib/use-preferences';
import { cn, focusRing, PageHeader } from '@/ui';

type ChoiceProps<Value extends string> = {
  readonly label: string;
  readonly value: Value;
  readonly options: readonly { readonly value: Value; readonly label: ReactNode }[];
  readonly onChange: (value: Value) => void;
  readonly isBusy: boolean;
};

// Buttons, not radios: radios would apply a new language at every arrow key press.
const Choice = <Value extends string>({
  label,
  value,
  options,
  onChange,
  isBusy,
}: ChoiceProps<Value>) => (
  <section className="flex flex-col gap-3">
    <h2 className="text-title-3 text-text-2">{label}</h2>
    <div
      role="group"
      aria-label={label}
      aria-busy={isBusy || undefined}
      className="flex flex-wrap gap-2"
    >
      {options.map((option) => {
        const isCurrent = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isCurrent}
            onClick={() => {
              if (!isCurrent) onChange(option.value);
            }}
            className={cn(
              'min-h-11 rounded-pill bg-surface-2 px-5 text-body-strong text-text-2 transition-colors duration-(--duration-fast)',
              'aria-pressed:bg-accent aria-pressed:text-on-accent',
              focusRing,
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  </section>
);

export const SettingsPage = ({
  locale,
  theme,
}: {
  readonly locale: Locale;
  readonly theme: Scheme;
}) => {
  const { t } = useTranslation();
  const { changeLocale, changeTheme, isSaving } = usePreferences();
  return (
    <>
      <PageHeader title={t('dashboard.nav.settings')} />
      <div className="flex max-w-xl flex-col gap-8">
        <Choice
          label={t('language.label')}
          value={locale}
          options={LOCALES.map((value) => ({
            value,
            label: <span lang={value}>{LOCALE_NAMES[value]}</span>,
          }))}
          onChange={changeLocale}
          isBusy={isSaving}
        />
        <Choice
          label={t('appearance.label')}
          value={theme}
          options={THEMES.map((value) => ({ value, label: t(`appearance.${value}`) }))}
          onChange={changeTheme}
          isBusy={isSaving}
        />
      </div>
    </>
  );
};
