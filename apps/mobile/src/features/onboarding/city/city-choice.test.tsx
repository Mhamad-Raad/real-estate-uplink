import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { createSampleApi } from '@uplink/api-client/sample';
import { createSamples } from '@uplink/contracts/samples';
import {
  getCurrentPositionAsync,
  getLastKnownPositionAsync,
  PermissionStatus,
  requestForegroundPermissionsAsync,
} from 'expo-location';
import { storage } from '@/lib/storage';
import { renderOnboarding } from '../tests/render';
import { CityChoice } from './city-choice';

// `@/ui` loads the gesture library, which needs native work these tests cannot do.
jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('expo-location', () => ({
  Accuracy: { Lowest: 1 },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied' },
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const [slemani, erbil] = createSamples().appConfig.cities;
const position = (latitude: number, longitude: number) => ({
  coords: {
    latitude,
    longitude,
    altitude: null,
    accuracy: 3000,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
  },
  timestamp: 0,
});

const allow = (isGranted: boolean) => {
  jest.mocked(requestForegroundPermissionsAsync).mockResolvedValue({
    granted: isGranted,
    status: isGranted ? PermissionStatus.GRANTED : PermissionStatus.DENIED,
    canAskAgain: true,
    expires: 'never',
  });
};

beforeEach(() => {
  storage.clearAll();
  jest.mocked(getLastKnownPositionAsync).mockResolvedValue(null);
  jest.mocked(getCurrentPositionAsync).mockReset();
});

const showChoice = async () => {
  const onChosen = jest.fn();
  await renderOnboarding(<CityChoice onChosen={onChosen} />);
  await screen.findByText('Slemani');
  return onChosen;
};

it('explains why it asks, then lists the cities we serve', async () => {
  await showChoice();
  expect(screen.getByText(/one city at a time/)).toBeTruthy();
  expect(screen.getByText('Erbil')).toBeTruthy();
});

it('picks a city by hand', async () => {
  const onChosen = await showChoice();
  await fireEvent.press(screen.getByText('Erbil'));
  expect(onChosen).toHaveBeenCalledWith(erbil);
});

it('picks the nearest city from the approximate location', async () => {
  allow(true);
  jest.mocked(getCurrentPositionAsync).mockResolvedValue(position(35.57, 45.41));
  const onChosen = await showChoice();
  await fireEvent.press(screen.getByText('Use my location'));
  await waitFor(() => {
    expect(onChosen).toHaveBeenCalledWith(slemani);
  });
  expect(getCurrentPositionAsync).toHaveBeenCalledWith({
    accuracy: 1,
    mayShowUserSettingsDialog: false,
  });
});

it('keeps the position off the phone storage and hands over only the city', async () => {
  allow(true);
  jest.mocked(getCurrentPositionAsync).mockResolvedValue(position(35.57, 45.41));
  const onChosen = await showChoice();
  const keysBefore = storage.getAllKeys();
  await fireEvent.press(screen.getByText('Use my location'));
  await waitFor(() => {
    expect(onChosen).toHaveBeenCalledTimes(1);
  });
  expect(storage.getAllKeys()).toEqual(keysBefore);
  expect(onChosen.mock.calls[0]).toEqual([slemani]);
});

it('does nothing with a fix that arrives after the screen closed', async () => {
  allow(true);
  let deliver: (value: ReturnType<typeof position>) => void = () => undefined;
  jest.mocked(getCurrentPositionAsync).mockReturnValue(
    new Promise((resolve) => {
      deliver = resolve;
    }),
  );
  const onChosen = jest.fn();
  const view = await renderOnboarding(<CityChoice onChosen={onChosen} />);
  await screen.findByText('Slemani');
  await fireEvent.press(screen.getByText('Use my location'));
  expect(getCurrentPositionAsync).toHaveBeenCalled();
  await view.unmount();
  deliver(position(35.57, 45.41));
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  expect(onChosen).not.toHaveBeenCalled();
});

it('uses a recent known position without waiting for a new one', async () => {
  allow(true);
  jest.mocked(getLastKnownPositionAsync).mockResolvedValue(position(36.2, 44.0));
  const onChosen = await showChoice();
  await fireEvent.press(screen.getByText('Use my location'));
  await waitFor(() => {
    expect(onChosen).toHaveBeenCalledWith(erbil);
  });
  expect(getCurrentPositionAsync).not.toHaveBeenCalled();
});

it('asks to pick by hand when location is refused', async () => {
  allow(false);
  const onChosen = await showChoice();
  await fireEvent.press(screen.getByText('Use my location'));
  expect(await screen.findByText('No problem. Pick your city below.')).toBeTruthy();
  expect(onChosen).not.toHaveBeenCalled();
});

it('says so when the phone is far from every city', async () => {
  allow(true);
  jest.mocked(getCurrentPositionAsync).mockResolvedValue(position(33.31, 44.36));
  await showChoice();
  await fireEvent.press(screen.getByText('Use my location'));
  expect(await screen.findByText("We're not near you yet. Pick a city below.")).toBeTruthy();
});

it('says so when the location cannot be read', async () => {
  allow(true);
  jest.mocked(getCurrentPositionAsync).mockRejectedValue(new Error('Location is off'));
  await showChoice();
  await fireEvent.press(screen.getByText('Use my location'));
  expect(
    await screen.findByText("We couldn't find your location. Pick your city below."),
  ).toBeTruthy();
});

it('marks the city already chosen', async () => {
  if (!slemani) throw new Error('The samples have Slemani.');
  storage.set('cityId', slemani.id);
  await showChoice();
  expect(screen.getByTestId(`city-${slemani.id}`).props.accessibilityState).toMatchObject({
    checked: true,
  });
});

it('shows placeholders while the cities load, and a retry when they fail', async () => {
  const api = createSampleApi({ failure: 'FORBIDDEN' });
  await renderOnboarding(<CityChoice onChosen={jest.fn()} />, { api });
  expect(await screen.findByText('Try again')).toBeTruthy();
  expect(screen.getByLabelText('Use my location').props.accessibilityState).toMatchObject({
    disabled: true,
  });
  api.controls.setFailure(null);
  await fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Slemani')).toBeTruthy();
});
