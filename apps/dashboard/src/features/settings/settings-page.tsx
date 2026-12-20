'use client';

import type { Scheme } from '@uplink/design-tokens';
import { LOCALE_NAMES, LOCALES, type Locale } from '@uplink/i18n';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { THEMES } from '@/lib/preferences';
import { usePreferences } from '@/lib/use-preferences';
import { cn, focusRing, LogoGrid, PageHeader } from '@/ui';

type ChoiceProps<Value extends string> = {
  readonly label: string;
  readonly value: Value;
  readonly options: readonly { readonly value: Value; readonly label: ReactNode }[];
  readonly onChange: (value: Value) => void;
  readonly isBusy: boolean;
  readonly isSaving: boolean;
};

// Buttons, not radios: radios would apply a new language at every arrow key press.
const Choice = <Value extends string>({
  label,
  value,
  options,
  onChange,
  isBusy,
  isSaving,
}: ChoiceProps<Value>) => {
  const headingId = useId();
  return (
    <section className="flex flex-col gap-3">
      <h2 id={headingId} className="text-title-3 text-text-2">
        {label}
      </h2>
      <div
        role="group"
        aria-labelledby={headingId}
        aria-busy={isSaving || undefined}
        className="flex flex-wrap gap-2"
      >
        {options.map((option) => {
          const isCurrent = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isCurrent}
              // While a save is on its way, another press would only queue a second one.
              aria-disabled={isBusy || undefined}
              onClick={() => {
                if (!isCurrent && !isBusy) onChange(option.value);
              }}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-pill bg-surface-2 px-5 text-body-strong text-text-2',
                'transition-colors duration-(--duration-fast) aria-disabled:cursor-progress',
                'aria-pressed:bg-accent aria-pressed:text-on-accent',
                focusRing,
              )}
            >
              {option.label}
            </button>
          );
        })}
        {isSaving && <LogoGrid size={18} isBlinking />}
      </div>
    </section>
  );
};

export const SettingsPage = ({
  locale,
  theme,
}: {
  readonly locale: Locale;
  readonly theme: Scheme;
}) => {
  const { t } = useTranslation();
  const { changeLocale, changeTheme, saving, isSlow } = usePreferences();
  // Every choice waits while any save runs; the loader shows only where the save is, once it is slow.
  const isBusy = saving !== undefined;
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
          isBusy={isBusy}
          isSaving={saving === 'locale' && isSlow}
        />
        <Choice
          label={t('appearance.label')}
          value={theme}
          options={THEMES.map((value) => ({ value, label: t(`appearance.${value}`) }))}
          onChange={changeTheme}
          isBusy={isBusy}
          isSaving={saving === 'theme' && isSlow}
        />
      </div>
    </>
  );
};
