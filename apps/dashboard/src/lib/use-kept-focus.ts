'use client';

import { useEffect, useRef } from 'react';

/**
 * A form switches its fields off while it saves, and the browser then drops the keyboard focus to
 * the top of the page. Call the returned function when the save starts: once the fields are on
 * again, the focus goes back to where it was.
 */
export const useKeptFocus = (isSaving: boolean) => {
  const kept = useRef<Element | null>(null);
  useEffect(() => {
    if (isSaving) return;
    const at = kept.current;
    kept.current = null;
    if (at instanceof HTMLElement && document.activeElement === document.body) at.focus();
  }, [isSaving]);
  return () => {
    kept.current = document.activeElement;
  };
};
