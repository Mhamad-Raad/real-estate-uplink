'use client';

import type { Scheme } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { saveLocale, saveTheme } from './save-preferences';

/** Saves a choice in the browser, then draws the page again with it. A failed save changes nothing. */
export const usePreferences = () => {
  const router = useRouter();
  const { t } = useTranslation();
  const [isSaving, startTransition] = useTransition();

  const save = (write: () => Promise<void>, undo?: () => void) => {
    startTransition(async () => {
      try {
        await write();
        router.refresh();
      } catch (error) {
        undo?.();
        toast.error(t('states.errorTitle'), { description: t('states.errorBody') });
        reportError(error);
      }
    });
  };

  const changeLocale = (locale: Locale) => {
    save(() => saveLocale(locale));
  };

  const changeTheme = (theme: Scheme) => {
    const root = document.documentElement;
    const previous = root.dataset.theme;
    // Switch at once; the saved cookie makes the next page load match.
    root.dataset.theme = theme;
    save(
      () => saveTheme(theme),
      () => {
        if (previous === undefined) delete root.dataset.theme;
        else root.dataset.theme = previous;
      },
    );
  };

  return { isSaving, changeLocale, changeTheme };
};
