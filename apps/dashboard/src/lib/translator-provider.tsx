'use client';

import { directionOf, type Locale } from '@uplink/i18n';
import type { Words } from '@uplink/i18n/messages';
import { createTranslatorFrom } from '@uplink/i18n/translator';
import { Direction } from 'radix-ui';
import { useMemo, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

/**
 * Words and reading direction for every client component under it. The server passes the words of
 * this one language, so the browser never downloads the other two.
 */
export const TranslatorProvider = ({
  locale,
  words,
  children,
}: {
  readonly locale: Locale;
  readonly words: Words;
  readonly children: ReactNode;
}) => {
  const translator = useMemo(
    () => createTranslatorFrom(locale, { [locale]: words }),
    [locale, words],
  );
  return (
    <I18nextProvider i18n={translator}>
      <Direction.Provider dir={directionOf(locale)}>{children}</Direction.Provider>
    </I18nextProvider>
  );
};
