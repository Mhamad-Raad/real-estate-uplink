'use client';

import type { Scheme } from '@uplink/design-tokens';
import { useSyncExternalStore } from 'react';

/** Dark is the default; `data-theme="light"` on <html> turns on light (globals.css). */
const read = (): Scheme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    observer.disconnect();
  };
};

/** The colour mode on screen, following an in-app switch at once. */
export const useScheme = (): Scheme => useSyncExternalStore(subscribe, read, () => 'dark');
