'use client';

import type { Scheme } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { saveLocale, saveTheme } from './save-preferences';

/** Saves a choice in the browser, then draws the page again with it. */
export const usePreferences = () => {
  const router = useRouter();
  const [isSaving, startTransition] = useTransition();
  const changeLocale = (locale: Locale) => {
    startTransition(async () => {
      await saveLocale(locale);
      router.refresh();
    });
  };
  const changeTheme = (theme: Scheme) => {
    // Switch at once; the saved cookie makes the next page load match.
    document.documentElement.dataset.theme = theme;
    startTransition(async () => {
      await saveTheme(theme);
      router.refresh();
    });
  };
  return { isSaving, changeLocale, changeTheme };
};
