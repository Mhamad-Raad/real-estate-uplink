'use client';

import { Accessibility, StyleInjector } from '@dnd-kit/dom';
import { getNonce } from 'get-nonce';
import { useEffect, useState } from 'react';

type Options = NonNullable<ConstructorParameters<typeof Accessibility>[1]>;
export type DragAnnouncements = NonNullable<Options['announcements']>;

/** Hands each event to the announcements of the latest render. */
class LatestAnnouncements implements DragAnnouncements {
  private current: DragAnnouncements;
  constructor(first: DragAnnouncements) {
    this.current = first;
  }
  update(next: DragAnnouncements) {
    this.current = next;
  }
  dragstart: DragAnnouncements['dragstart'] = (event, manager) =>
    this.current.dragstart(event, manager);
  dragover: NonNullable<DragAnnouncements['dragover']> = (event, manager) =>
    this.current.dragover?.(event, manager);
  dragend: DragAnnouncements['dragend'] = (event, manager) => this.current.dragend(event, manager);
}

/**
 * Spoken steps for keyboard and screen reader dragging, in our words. The plugin reads its options
 * once, so the announcements go through a relay that always uses the latest names and language.
 * With them comes the page's nonce, which the styles added while dragging need.
 */
export const useDragAccessibility = (instructions: string, announcements: DragAnnouncements) => {
  const [relay] = useState(() => new LatestAnnouncements(announcements));
  useEffect(() => {
    relay.update(announcements);
  });
  const [plugins] = useState(() => {
    const nonce = getNonce();
    return [
      StyleInjector.configure(nonce === undefined ? {} : { nonce }),
      Accessibility.configure({
        screenReaderInstructions: { draggable: instructions },
        announcements: relay,
      }),
    ];
  });
  return plugins;
};
