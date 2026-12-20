'use client';

import type { Scheme } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { useState, useTransition } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { saveLocale, saveTheme } from './save-preferences';

type Preference = 'locale' | 'theme';

/**
 * Saves a choice in the browser. Setting the cookie in a server function already sends the page back
 * drawn with it, in the same response. A failed save changes nothing and says so.
 */
export const usePreferences = () => {
  const { t } = useTranslation();
  const [isPending, startTransition] = useTransition();
  const [saving, setSaving] = useState<Preference>();

  const save = (preference: Preference, write: () => Promise<void>, undo?: () => void) => {
    if (isPending) return;
    setSaving(preference);
    startTransition(async () => {
      try {
        await write();
      } catch (error) {
        undo?.();
        toast.error(t('states.errorTitle'), { description: t('states.errorBody') });
        reportError(error);
      }
    });
  };

  const changeLocale = (locale: Locale) => {
    save('locale', () => saveLocale(locale));
  };

  const changeTheme = (theme: Scheme) => {
    const root = document.documentElement;
    const previous = root.dataset.theme;
    // Switch at once; the saved cookie makes the next page load match.
    root.dataset.theme = theme;
    save(
      'theme',
      () => saveTheme(theme),
      () => {
        if (previous === undefined) delete root.dataset.theme;
        else root.dataset.theme = previous;
      },
    );
  };

  return { saving: isPending ? saving : undefined, changeLocale, changeTheme };
};
