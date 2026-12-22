'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { cn, focusRing } from '@/ui';
import { NAV_ITEMS, type NavItem } from './nav-items';

const useLabel = () => {
  const { t } = useTranslation();
  // The kit page is for the team only, so its name is not translated.
  return (item: NavItem) =>
    item.key === 'kit' ? <span lang="en">Kit</span> : t(`dashboard.nav.${item.key}`);
};

export const NavList = ({ onNavigate }: { readonly onNavigate?: () => void }) => {
  const { t } = useTranslation();
  const pathname = usePathname();
  const label = useLabel();
  return (
    <nav aria-label={t('dashboard.nav.label')}>
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const isCurrent = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                {...(onNavigate && { onClick: onNavigate })}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-pill px-4 text-body-strong text-text-2',
                  'transition-colors duration-(--duration-fast) hover:bg-surface-2 hover:text-text',
                  isCurrent && 'bg-accent/15 text-accent hover:bg-accent/15 hover:text-accent',
                  focusRing,
                )}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                {label(item)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
