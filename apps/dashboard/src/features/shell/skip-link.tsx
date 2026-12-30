'use client';

import type { ReactNode } from 'react';

type SkipLinkProps = {
  readonly targetId: string;
  readonly className: string;
  readonly children: ReactNode;
};

/**
 * Moves the focus past the sections to the content. The browser's own jump would add a history
 * entry the router did not write, and the router ignores Back to such an entry: the address would
 * change while the page stayed. Without JavaScript it is a plain link to the content.
 */
export const SkipLink = ({ targetId, className, children }: SkipLinkProps) => (
  <a
    href={`#${targetId}`}
    className={className}
    onClick={(event) => {
      const target = document.getElementById(targetId);
      if (target === null) return;
      event.preventDefault();
      target.focus({ preventScroll: true });
      target.scrollIntoView();
    }}
  >
    {children}
  </a>
);
