import type { SignedInStaff } from '@uplink/contracts';
import type { ReactNode } from 'react';
import { StaffRoleProvider } from '@/lib/staff-role';
import { getTranslate } from '@/lib/translate';
import { readPreferences } from '@/lib/read-preferences';
import { Brand } from './brand';
import { NavList } from './nav-list';
import { SampleNote } from './sample-note';
import { SessionKeepAlive } from './session-keep-alive';
import { SkipLink } from './skip-link';
import { TopBar } from './top-bar';

type ShellProps = {
  /** Who is signed in; undefined on sample data. */
  readonly staff: SignedInStaff | undefined;
  readonly children: ReactNode;
};

export const Shell = async ({ staff, children }: ShellProps) => {
  const { locale, theme } = await readPreferences();
  const t = await getTranslate();
  return (
    <StaffRoleProvider staff={staff}>
      {staff === undefined ? null : <SessionKeepAlive memberId={staff.id} role={staff.role} />}
      <SkipLink
        targetId="main"
        className="sr-only rounded-pill bg-accent text-body-strong text-on-accent focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:px-5 focus:py-3"
      >
        {t('dashboard.skipToContent')}
      </SkipLink>
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[17rem_1fr]">
        <aside className="hidden border-e border-line bg-bg-raised lg:block">
          <div className="sticky top-0 flex h-dvh flex-col gap-8 overflow-y-auto p-5">
            <div className="px-2 pt-2">
              <Brand />
            </div>
            <NavList />
          </div>
        </aside>
        <div className="flex min-w-0 flex-col">
          <TopBar locale={locale} theme={theme} />
          <main
            id="main"
            tabIndex={-1}
            className="outline-none mx-auto w-full max-w-6xl flex-1 px-4 py-8 lg:px-8"
          >
            <SampleNote />
            {children}
          </main>
        </div>
      </div>
    </StaffRoleProvider>
  );
};
