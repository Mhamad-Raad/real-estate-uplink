'use client';

import type { Scheme } from '@uplink/design-tokens';
import { LOCALE_NAMES, LOCALES, type Locale } from '@uplink/i18n';
import { RadioGroup } from 'radix-ui';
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
};

const Choice = <Value extends string>({ label, value, options, onChange }: ChoiceProps<Value>) => (
  <section className="flex flex-col gap-3">
    <h2 className="text-title-3 text-text-2">{label}</h2>
    <RadioGroup.Root
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        const option = options.find((item) => item.value === next);
        if (option) onChange(option.value);
      }}
      className="flex flex-wrap gap-2"
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            'min-h-11 rounded-pill bg-surface-2 px-5 text-body-strong text-text-2 transition-colors duration-(--duration-fast)',
            'data-[state=checked]:bg-accent data-[state=checked]:text-on-accent',
            focusRing,
          )}
        >
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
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
  const { changeLocale, changeTheme } = usePreferences();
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
        />
        <Choice
          label={t('appearance.label')}
          value={theme}
          options={THEMES.map((value) => ({ value, label: t(`appearance.${value}`) }))}
          onChange={changeTheme}
        />
      </div>
    </>
  );
};
