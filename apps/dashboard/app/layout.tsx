import { directionOf } from '@uplink/i18n';
import { messages } from '@uplink/i18n/messages';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { fontVariables } from '@/lib/fonts';
import { readPreferences } from '@/lib/read-preferences';
import { StaffRoleProvider } from '@/lib/staff-role';
import { getTranslate } from '@/lib/translate';
import { TranslatorProvider } from '@/lib/translator-provider';
import { PreferencesProvider } from '@/lib/use-preferences';
import { SampleApiProvider } from '@/mocks';
import { privateSampleHouses } from '@/mocks/private-samples';
import { Toaster } from '@/ui';
import './globals.css';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslate();
  return {
    title: { default: t('app.name'), template: `%s · ${t('app.name')}` },
    // Staff only: keep it out of search engines.
    robots: { index: false, follow: false },
  };
};

const RootLayout = async ({ children }: { readonly children: ReactNode }) => {
  const { locale, theme } = await readPreferences();
  const dir = directionOf(locale);
  return (
    <html lang={locale} dir={dir} data-theme={theme} className={fontVariables}>
      <body>
        <TranslatorProvider locale={locale} words={messages[locale]}>
          <PreferencesProvider>
            <SampleApiProvider privateHouses={privateSampleHouses()}>
              <StaffRoleProvider>{children}</StaffRoleProvider>
            </SampleApiProvider>
          </PreferencesProvider>
          <Toaster theme={theme} dir={dir} />
        </TranslatorProvider>
      </body>
    </html>
  );
};

export default RootLayout;
