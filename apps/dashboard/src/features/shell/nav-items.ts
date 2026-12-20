import type { Route } from 'next';
import type { LucideIcon } from 'lucide-react';
import { Building2, Inbox, LayoutGrid, Rotate3d, Settings, Users } from 'lucide-react';
import { isKitEnabled } from '@/lib/kit-enabled';

export type NavKey = 'houses' | 'tours' | 'submissions' | 'leads' | 'settings';

export type NavItem = { readonly href: Route; readonly icon: LucideIcon } & (
  { readonly key: NavKey } | { readonly key: 'kit' }
);

export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'houses', href: '/houses', icon: Building2 },
  { key: 'tours', href: '/tours', icon: Rotate3d },
  { key: 'submissions', href: '/submissions', icon: Inbox },
  { key: 'leads', href: '/leads', icon: Users },
  { key: 'settings', href: '/settings', icon: Settings },
  ...(isKitEnabled ? [{ key: 'kit', href: '/kit', icon: LayoutGrid } as const] : []),
];
