import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createQueryClient, UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { createTranslator } from '@uplink/i18n/messages';
import { I18nextProvider } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/ui';
import { submitForm } from '../form-store';
import { SubmitScreen } from './submit-screen';

const mockRouter = { push: jest.fn<undefined, [unknown]>(), back: jest.fn(), dismissTo: jest.fn() };
const mockNetwork = { isConnected: true, isInternetReachable: true };

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useFocusEffect: jest.fn() }));
jest.mock('expo-network', () => ({ useNetworkState: () => mockNetwork }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const clients: ReturnType<typeof createQueryClient>[] = [];

const show = (api: SampleApi = createSampleApi({ now: () => SAMPLE_EPOCH })) => {
  const client = createQueryClient();
  clients.push(client);
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <I18nextProvider i18n={createTranslator('en')}>
        <UplinkApiProvider api={api} queryClient={client}>
          <ToastProvider>
            <SubmitScreen />
          </ToastProvider>
        </UplinkApiProvider>
      </I18nextProvider>
    </SafeAreaProvider>,
  );
};

const press = (text: string) => fireEvent.press(screen.getByText(text));

/** Fills the first three steps and stops on the last one. */
const fillUpToFinish = async () => {
  await fireEvent.changeText(screen.getByTestId('submit-name'), 'Hama Karim');
  await fireEvent.changeText(screen.getByTestId('submit-phone'), '0750 123 4567');
  await press('Next');
  await fireEvent.press(await screen.findByText('Slemani'));
  await fireEvent.press(screen.getByTestId('submit-area'));
  await fireEvent.changeText(screen.getByTestId('area-search'), 'sarch');
  await fireEvent.press(await screen.findByText('Sarchnar'));
  await press('House');
  await press('Sell it');
  await press('Next');
  await fireEvent.changeText(screen.getByTestId('submit-price'), '120,000');
  expect(screen.getByText(/\$120,000/)).toBeTruthy();
  await press('Next');
};

describe('SubmitScreen', () => {
  beforeEach(() => {
    submitForm.reset();
    jest.clearAllMocks();
    mockNetwork.isConnected = true;
  });

  // Cached queries keep timers; clearing them lets the test run end.
  afterEach(() => {
    for (const client of clients.splice(0)) client.clear();
  });

  it('shows what is missing before it moves on', async () => {
    await show();
    expect(screen.getByLabelText('Step 1 of 4')).toBeTruthy();
    await press('Next');
    expect(screen.getByText('Write your name.')).toBeTruthy();
    expect(screen.getByText('Write your mobile number.')).toBeTruthy();
    expect(screen.getByLabelText('Step 1 of 4')).toBeTruthy();
  });

  it('walks through the steps and sends with a reference', async () => {
    await show();
    await fillUpToFinish();
    expect(screen.getByLabelText('Step 4 of 4')).toBeTruthy();
    await press('Send');
    expect(screen.getByText('You need to agree before sending.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('submit-consent'));
    await press('Send');
    await waitFor(() => {
      expect(mockRouter.push).toHaveBeenCalledTimes(1);
    });
    const target = mockRouter.push.mock.calls[0]?.[0];
    expect(target).toMatchObject({ pathname: '/submission/[reference]' });
    expect(JSON.stringify(target)).toMatch(/"reference":"SUB-\d{4}"/);
    expect(submitForm.get().draft.ownerName).toBe('');
  });

  it('keeps the form and offers a retry when sending fails', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    await show(api);
    await fillUpToFinish();
    await fireEvent.press(screen.getByTestId('submit-consent'));
    api.controls.setFailure('RATE_LIMITED');
    await press('Send');
    expect(await screen.findByText(/You sent this many times/)).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
    expect(submitForm.get().draft.ownerName).toBe('Hama Karim');
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('sends a retry with the same key, and a changed form with a new one', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    const calls = jest.spyOn(api.public, 'createSubmission');
    const keyOf = (call: number) => calls.mock.calls[call]?.[1].idempotencyKey;
    await show(api);
    await fillUpToFinish();
    await fireEvent.press(screen.getByTestId('submit-consent'));
    api.controls.setFailure('NETWORK');
    await press('Send');
    expect(await screen.findByText('Try again')).toBeTruthy();
    await press('Try again');
    await waitFor(() => {
      expect(calls).toHaveBeenCalledTimes(2);
    });
    expect(keyOf(1)).toBe(keyOf(0));
    // Only once that send has failed too does the form open again.
    expect(await screen.findByText('Try again')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('submit-notes'), 'Second floor');
    api.controls.setFailure(null);
    // The changed form has not been sent yet, so the old failure no longer speaks for it.
    expect(screen.queryByText(/It did not reach us/)).toBeNull();
    await press('Send');
    await waitFor(() => {
      expect(mockRouter.push).toHaveBeenCalledTimes(1);
    });
    expect(keyOf(2)).not.toBe(keyOf(0));
  });

  it('says why the area was refused, until the owner picks another one', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    jest
      .spyOn(api.public, 'createSubmission')
      .mockRejectedValueOnce(
        new UplinkApiError('VALIDATION_FAILED', 'Refused', { details: { rule: 'area_archived' } }),
      );
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await show(api);
    await fillUpToFinish();
    await fireEvent.press(screen.getByTestId('submit-consent'));
    await press('Send');
    expect(await screen.findByLabelText('Step 2 of 4')).toBeTruthy();
    expect(screen.getByText(/We cannot take houses in this area/)).toBeTruthy();
    expect(screen.queryByText('Choose the area.')).toBeNull();
    expect(announce).toHaveBeenLastCalledWith(
      expect.stringMatching(/^Step 2 of 4\. .*We cannot take houses in this area/),
    );

    await fireEvent.press(screen.getByTestId('submit-area'));
    await fireEvent.press(await screen.findByText('Sarchnar'));
    expect(screen.queryByText(/We cannot take houses in this area/)).toBeNull();
    await press('Next');
    await press('Next');
    expect(screen.queryByText(/Some details are not right/)).toBeNull();
    await press('Send');
    await waitFor(() => {
      expect(mockRouter.push).toHaveBeenCalledTimes(1);
    });
  });

  it('says when the phone is offline and does not send', async () => {
    mockNetwork.isConnected = false;
    submitForm.goTo('finish');
    await show();
    expect(screen.getByText(/You are offline/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('shows the cities loading, then an error with a retry', async () => {
    submitForm.goTo('house');
    const slow = createSampleApi({ latencyMs: 60_000 });
    const view = await show(slow);
    expect(screen.getByLabelText('Loading')).toBeTruthy();
    await view.unmount();
    await show(createSampleApi({ failure: 'FORBIDDEN' }));
    expect(await screen.findByText('Try again')).toBeTruthy();
  });
});
