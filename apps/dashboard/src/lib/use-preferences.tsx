'use client';

import type { Scheme } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { saveLocale, saveTheme } from './save-preferences';

type Preference = 'locale' | 'theme';

type Preferences = {
  /** What is being saved right now, if anything. Every choice waits until it is done. */
  readonly saving: Preference | undefined;
  /** True once a save has taken long enough (400 ms) to deserve a loader. */
  readonly isSlow: boolean;
  readonly changeLocale: (locale: Locale) => void;
  readonly changeTheme: (theme: Scheme) => void;
};

const PreferencesContext = createContext<Preferences | undefined>(undefined);

const SLOW_AFTER_MS = 400;

/**
 * One save at a time for the whole page, so the top bar and Settings never race each other. Setting
 * the cookie in a server function already sends the page back drawn with it, in the same response.
 * A failed save changes nothing and says so.
 */
export const PreferencesProvider = ({ children }: { readonly children: ReactNode }) => {
  const { t } = useTranslation();
  const [isPending, startTransition] = useTransition();
  const [saving, setSaving] = useState<Preference>();
  const [isSlow, setIsSlow] = useState(false);
  // Read synchronously, so a second press in the same frame is refused too.
  const isBusy = useRef(false);

  useEffect(() => {
    if (!isPending) return undefined;
    const timer = setTimeout(() => {
      setIsSlow(true);
    }, SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isPending]);

  const save = (preference: Preference, write: () => Promise<void>, undo?: () => void) => {
    isBusy.current = true;
    setSaving(preference);
    startTransition(async () => {
      try {
        await write();
      } catch (error) {
        undo?.();
        toast.error(t('states.errorTitle'), { description: t('states.errorBody') });
        reportError(error);
      } finally {
        isBusy.current = false;
      }
    });
  };

  const changeLocale = (locale: Locale) => {
    if (isBusy.current) return;
    save('locale', () => saveLocale(locale));
  };

  const changeTheme = (theme: Scheme) => {
    if (isBusy.current) return;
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

  return (
    <PreferencesContext
      value={{ saving: isPending ? saving : undefined, isSlow, changeLocale, changeTheme }}
    >
      {children}
    </PreferencesContext>
  );
};

export const usePreferences = () => {
  const preferences = useContext(PreferencesContext);
  if (preferences === undefined) throw new Error('usePreferences needs a PreferencesProvider');
  return preferences;
};
