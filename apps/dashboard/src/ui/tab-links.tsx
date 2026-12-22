'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { focusRing } from './button-styles';
import { cn } from './cn';

type TabLinksProps = {
  readonly label: string;
  readonly tabs: readonly { readonly href: Route; readonly label: string }[];
};

/** Tabs that are pages of their own, so each one has its own address and can be shared. */
export const TabLinks = ({ label, tabs }: TabLinksProps) => {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="mb-6 overflow-x-auto">
      <ul className="flex w-fit gap-1 rounded-pill bg-surface-2 p-1">
        {tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={pathname === tab.href ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center whitespace-nowrap rounded-pill px-4 text-body-strong text-text-2',
                'transition-colors duration-(--duration-fast) hover:text-text',
                'aria-[current=page]:bg-accent aria-[current=page]:text-on-accent',
                focusRing,
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
};
