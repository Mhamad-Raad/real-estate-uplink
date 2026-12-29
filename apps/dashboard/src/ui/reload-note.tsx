'use client';

import { useLayoutEffect, useRef } from 'react';
import { Button } from './button';

type ReloadNoteProps = {
  readonly title: string;
  readonly body: string;
  readonly reloadLabel: string;
  readonly isReloading?: boolean;
  readonly onReload: () => void;
};

const FIRST_FIELD = ':is(input, textarea, button):enabled:not([aria-hidden], [tabindex="-1"])';

/**
 * When the note goes away with the keyboard on it (Reload worked), the keyboard goes to the first
 * field of its form, or of the part marked `data-reload-scope`, instead of the top of the page.
 */
const useFocusHandover = () => {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const note = box.current;
    return () => {
      if (!note?.contains(document.activeElement)) return;
      const scope = note.closest('form, [data-reload-scope]');
      scope?.querySelector<HTMLElement>(FIRST_FIELD)?.focus();
    };
  }, []);
  return box;
};

/** A save that cannot go through until the page has the newest version. What was typed stays. */
export const ReloadNote = ({
  title,
  body,
  reloadLabel,
  isReloading = false,
  onReload,
}: ReloadNoteProps) => (
  <div
    ref={useFocusHandover()}
    role="alert"
    className="flex flex-col gap-3 rounded-card border border-warning/50 bg-warning/12 p-4"
  >
    <p className="text-body-strong text-text">{title}</p>
    <p className="text-body text-text-2">{body}</p>
    <div>
      <Button variant="secondary" isLoading={isReloading} onClick={onReload}>
        {reloadLabel}
      </Button>
    </div>
  </div>
);
