'use client';

import type { Scheme } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { CircleUserRound, Languages, LogOut, Menu as MenuIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_OPTIONS, useThemeOptions } from '@/lib/preference-options';
import { usePreferences } from '@/lib/use-preferences';
import {
  Button,
  LogoGrid,
  Menu,
  MenuChoice,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  Sheet,
} from '@/ui';
import { Brand } from './brand';
import { NavList } from './nav-list';
import { RoleChoice } from './role-choice';

type TopBarProps = { readonly locale: Locale; readonly theme: Scheme };

export const TopBar = ({ locale, theme }: TopBarProps) => {
  const { t } = useTranslation();
  const [isNavOpen, setIsNavOpen] = useState(false);
  const { changeLocale, changeTheme, saving, isSlow } = usePreferences();
  const themeOptions = useThemeOptions();
  return (
    <header className="sticky top-0 z-30 flex min-h-16 items-center gap-3 border-b border-(--glass-bar-border) bg-(--glass-bar-tint) px-4 backdrop-blur-(--glass-bar-blur) lg:px-8">
      <Sheet
        side="start"
        open={isNavOpen}
        onOpenChange={setIsNavOpen}
        title={t('dashboard.nav.label')}
        trigger={
          <Button
            variant="ghost"
            size="icon"
            className="text-text lg:hidden"
            aria-label={t('dashboard.nav.open')}
          >
            <MenuIcon aria-hidden className="size-5" />
          </Button>
        }
      >
        <NavList
          onNavigate={() => {
            setIsNavOpen(false);
          }}
        />
      </Sheet>
      <span className="lg:hidden">
        <Brand />
      </span>
      <div className="ms-auto flex items-center gap-1">
        <Menu
          trigger={
            <Button
              variant="ghost"
              size="icon"
              className="text-text"
              aria-label={t('language.label')}
              aria-busy={saving === 'locale' || undefined}
            >
              {saving === 'locale' && isSlow ? (
                <LogoGrid size={18} isBlinking />
              ) : (
                <Languages aria-hidden className="size-5" />
              )}
            </Button>
          }
        >
          <MenuChoice
            label={t('language.label')}
            value={locale}
            options={LANGUAGE_OPTIONS}
            onChange={changeLocale}
            disabled={saving !== undefined}
          />
        </Menu>
        <Menu
          trigger={
            <Button
              variant="ghost"
              size="icon"
              className="text-text"
              aria-label={t('dashboard.account.label')}
            >
              <CircleUserRound aria-hidden className="size-6" />
            </Button>
          }
        >
          <MenuLabel>{t('dashboard.account.staff')}</MenuLabel>
          <MenuSeparator />
          <MenuChoice
            label={t('appearance.label')}
            value={theme}
            options={themeOptions}
            onChange={changeTheme}
            disabled={saving !== undefined}
          />
          <MenuSeparator />
          <RoleChoice />
          <MenuSeparator />
          {/* Sign-in arrives with staff accounts; until then there is nothing to sign out of. */}
          <MenuItem disabled>
            <LogOut aria-hidden className="size-4 rtl:-scale-x-100" />
            {t('dashboard.account.signOut')}
          </MenuItem>
        </Menu>
      </div>
    </header>
  );
};
