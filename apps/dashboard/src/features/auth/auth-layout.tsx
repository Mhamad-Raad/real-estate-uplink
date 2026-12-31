import type { ReactNode } from 'react';
import { getTranslate } from '@/lib/translate';
import { HouseMark } from '@/ui';
import { ForgetLastMember } from './forget-last-member';

/** Sign-in steps: no sections, only the mark and one card. */
export const AuthLayout = async ({ children }: { readonly children: ReactNode }) => {
  const t = await getTranslate();
  return (
    <main
      id="main"
      className="flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-10"
    >
      <ForgetLastMember />
      <span className="flex items-center gap-3">
        <HouseMark size={40} />
        <span lang="en" dir="ltr" className="text-title-2 whitespace-nowrap">
          {t('app.name')}
        </span>
      </span>
      <div className="w-full max-w-md rounded-card border border-line bg-surface p-6">
        {children}
      </div>
    </main>
  );
};
