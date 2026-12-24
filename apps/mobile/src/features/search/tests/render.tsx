import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { createTranslator } from '@uplink/i18n/messages';
import type { Locale } from '@uplink/i18n';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};

const clients: ReturnType<typeof createQueryClient>[] = [];

// A query cache keeps timers for minutes, which would keep the test run open.
afterEach(() => {
  clients.splice(0).forEach((client) => {
    client.clear();
  });
});

export const sampleApiForTests = () => createSampleApi({ now: () => SAMPLE_EPOCH });

type Options = { readonly api?: SampleApi; readonly locale?: Locale };

/** A screen with the sample API, the words and the safe areas, as the app gives them. */
export const renderScreen = async (element: ReactElement, options: Options = {}) => {
  const api = options.api ?? sampleApiForTests();
  const client = createQueryClient();
  clients.push(client);
  // Error states show at once instead of after the app's retries.
  client.setDefaultOptions({ queries: { retry: false } });
  const view = await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <UplinkApiProvider api={api} queryClient={client}>
        <I18nextProvider i18n={createTranslator(options.locale ?? 'en')}>{element}</I18nextProvider>
      </UplinkApiProvider>
    </SafeAreaProvider>,
  );
  return { ...view, api, client };
};

/** Text without the direction marks the formatters add. */
export const plain = (text: unknown) => String(text).replace(/[\u2066-\u2069]/g, '');
