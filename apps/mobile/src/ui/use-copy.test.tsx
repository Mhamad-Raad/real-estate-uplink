import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { setStringAsync } from 'expo-clipboard';
import { Platform, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from './toast';
import { useCopy } from './use-copy';

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const CopyCode = () => {
  const copy = useCopy({ copied: 'Copied', failed: 'Not copied' });
  return (
    <Text
      onPress={() => {
        copy('UPL-0001');
      }}
    >
      Copy
    </Text>
  );
};

const copyOn = async (os: 'ios' | 'android', version: number) => {
  jest.replaceProperty(Platform, 'OS', os);
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ToastProvider>
        <CopyCode />
      </ToastProvider>
    </SafeAreaProvider>,
  );
  await fireEvent.press(screen.getByText('Copy'));
  await act(async () => {
    await Promise.resolve();
  });
  expect(setStringAsync).toHaveBeenCalledWith('UPL-0001');
};

afterEach(() => {
  jest.restoreAllMocks();
});

it('says it copied on iOS and on Android before 13', async () => {
  await copyOn('ios', 26);
  expect(screen.getByText('Copied')).toBeTruthy();
  await screen.unmount();
  await copyOn('android', 32);
  expect(screen.getByText('Copied')).toBeTruthy();
});

it('leaves it to Android 13 and later, which show their own message', async () => {
  await copyOn('android', 33);
  expect(screen.queryByText('Copied')).toBeNull();
});

it('says when the copy failed, on every phone', async () => {
  jest.mocked(setStringAsync).mockRejectedValueOnce(new Error('No clipboard'));
  await copyOn('android', 33);
  expect(screen.getByText('Not copied')).toBeTruthy();
});
