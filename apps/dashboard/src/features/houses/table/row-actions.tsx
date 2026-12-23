'use client';

import { isolateLtr } from '@uplink/i18n';
import { Ellipsis } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Button, Menu, MenuItem, MenuSeparator, toast } from '@/ui';
import { editorTabHref, type EditorTab } from '../editor-tabs';

const TAB_ACTIONS = ['prices', 'location', 'photos'] as const satisfies readonly EditorTab[];

// Typed routes check only literal links; a built one needs the cast (Next.js typedRoutes docs).
const tourHref = (code: string) => `/tours/${encodeURIComponent(code)}` as Route;

/** What can be done to one house from its row: open a part of the editor, or copy its code. */
export const RowActions = ({ code }: { readonly code: string }) => {
  const { t } = useTranslation();
  const router = useRouter();
  const shownCode = isolateLtr(code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(t('dashboardHousesTable.actions.copied', { code: shownCode }));
    } catch (error) {
      reportError(error);
      toast.error(t('dashboardHousesTable.actions.copyFailed'));
    }
  };
  return (
    <Menu
      trigger={
        <Button
          variant="ghost"
          size="icon"
          className="text-text-2"
          aria-label={t('dashboardHousesTable.actions.open', { code: shownCode })}
        >
          <Ellipsis aria-hidden className="size-5" />
        </Button>
      }
    >
      <MenuItem
        onSelect={() => {
          router.push(editorTabHref(code, 'details'));
        }}
      >
        {t('dashboardHouses.edit', { code: shownCode })}
      </MenuItem>
      {TAB_ACTIONS.map((tab) => (
        <MenuItem
          key={tab}
          onSelect={() => {
            router.push(editorTabHref(code, tab));
          }}
        >
          {t(`dashboardHouses.tabs.${tab}`)}
        </MenuItem>
      ))}
      <MenuItem
        onSelect={() => {
          router.push(tourHref(code));
        }}
      >
        {t('dashboardTours.edit', { code: shownCode })}
      </MenuItem>
      <MenuSeparator />
      <MenuItem
        onSelect={() => {
          void copy();
        }}
      >
        {t('dashboardHousesTable.actions.copy')}
      </MenuItem>
    </Menu>
  );
};
