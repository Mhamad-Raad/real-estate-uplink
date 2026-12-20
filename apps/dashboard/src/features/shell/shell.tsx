import type { ReactNode } from 'react';
import { readPreferences } from '@/lib/read-preferences';
import { Brand } from './brand';
import { NavList } from './nav-list';
import { TopBar } from './top-bar';

export const Shell = async ({ children }: { readonly children: ReactNode }) => {
  const { locale, theme } = await readPreferences();
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[17rem_1fr]">
      <aside className="hidden border-e border-line bg-bg-raised lg:block">
        <div className="sticky top-0 flex h-dvh flex-col gap-8 p-5">
          <div className="px-2 pt-2">
            <Brand />
          </div>
          <NavList />
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <TopBar locale={locale} theme={theme} />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
};
