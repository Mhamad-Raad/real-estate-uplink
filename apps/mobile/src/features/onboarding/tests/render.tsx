import { render } from '@testing-library/react-native';
import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import type { Locale } from '@uplink/i18n';
import { createTranslator } from '@uplink/i18n/messages';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/ui';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const clients: ReturnType<typeof createQueryClient>[] = [];

// A query cache keeps timers for minutes, which would keep the test run open.
afterEach(() => {
  clients.splice(0).forEach((client) => {
    client.clear();
  });
});

/** Renders a first-launch piece with everything the app puts around it, on a fresh sample API. */
export const renderOnboarding = (
  element: ReactElement,
  {
    locale = 'en',
    api = createSampleApi(),
    client: queryClient = createQueryClient(),
  }: { locale?: Locale; api?: SampleApi; client?: ReturnType<typeof createQueryClient> } = {},
) => {
  clients.push(queryClient);
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <UplinkApiProvider api={api} queryClient={queryClient}>
        <I18nextProvider i18n={createTranslator(locale)}>
          <ToastProvider>{element}</ToastProvider>
        </I18nextProvider>
      </UplinkApiProvider>
    </SafeAreaProvider>,
  );
};
