import type { Route } from 'next';
import type { LucideIcon } from 'lucide-react';
import {
  Building2,
  History,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  LayoutList,
  MapPinned,
  Rotate3d,
  Settings,
  UserCog,
  Users,
} from 'lucide-react';
import { isKitEnabled } from '@/lib/kit-enabled';

export type NavKey =
  | 'overview'
  | 'houses'
  | 'tours'
  | 'submissions'
  | 'leads'
  | 'homeSections'
  | 'areas'
  | 'team'
  | 'activity'
  | 'settings';

export type NavItem = { readonly href: Route; readonly icon: LucideIcon } & (
  { readonly key: NavKey } | { readonly key: 'kit' }
);

export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'overview', href: '/overview', icon: LayoutDashboard },
  { key: 'houses', href: '/houses', icon: Building2 },
  { key: 'tours', href: '/tours', icon: Rotate3d },
  { key: 'submissions', href: '/submissions', icon: Inbox },
  { key: 'leads', href: '/leads', icon: Users },
  { key: 'homeSections', href: '/home-sections', icon: LayoutList },
  { key: 'areas', href: '/areas', icon: MapPinned },
  { key: 'team', href: '/team', icon: UserCog },
  { key: 'activity', href: '/activity', icon: History },
  { key: 'settings', href: '/settings', icon: Settings },
  ...(isKitEnabled ? [{ key: 'kit', href: '/kit', icon: LayoutGrid } as const] : []),
];
