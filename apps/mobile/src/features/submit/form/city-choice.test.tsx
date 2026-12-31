import { screen, waitFor } from '@testing-library/react-native';
import { queryKeys } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { createSamples } from '@uplink/contracts/samples';
import { createAppQueryClient } from '@/lib/app-config-copy';
import { storage } from '@/lib/storage';
import { renderOnboarding } from '../../onboarding/tests/render';
import { CityChoice } from './city-choice';

jest.mock('react-native-gesture-handler', () => ({}));

it('reads "Loading" as one stop while the cities load', async () => {
  storage.clearAll();
  const api = createSampleApi({ latencyMs: 60_000 });
  await renderOnboarding(<CityChoice cityId={null} onChange={jest.fn()} />, { api });
  expect(screen.getByLabelText('Loading').props.accessible).toBe(true);
});

it('offers the kept cities when the refresh fails', async () => {
  storage.set('app-config', JSON.stringify(createSamples().appConfig));
  const client = createAppQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  const api = createSampleApi({ failure: 'NETWORK' });
  await renderOnboarding(<CityChoice cityId={null} onChange={jest.fn()} />, { api, client });
  await waitFor(() => {
    expect(client.getQueryState(queryKeys.public.appConfig())?.status).toBe('error');
  });
  expect(screen.getByText('Slemani')).toBeTruthy();
  expect(screen.queryByText('Try again')).toBeNull();
});
