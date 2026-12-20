'use client';

import { directionOf, type Locale } from '@uplink/i18n';
import { createTranslator } from '@uplink/i18n/messages';
import { Direction } from 'radix-ui';
import { useMemo, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

/** Words and reading direction for every client component under it. */
export const TranslatorProvider = ({
  locale,
  children,
}: {
  readonly locale: Locale;
  readonly children: ReactNode;
}) => {
  const translator = useMemo(() => createTranslator(locale), [locale]);
  return (
    <I18nextProvider i18n={translator}>
      <Direction.Provider dir={directionOf(locale)}>{children}</Direction.Provider>
    </I18nextProvider>
  );
};
