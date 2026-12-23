import {
  getCurrentPositionAsync,
  getLastKnownPositionAsync,
  PermissionStatus,
  requestForegroundPermissionsAsync,
} from 'expo-location';
import { locatePhone } from './locate-phone';

jest.mock('expo-location', () => ({
  Accuracy: { Lowest: 1 },
  PermissionStatus: { GRANTED: 'granted' },
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(requestForegroundPermissionsAsync).mockResolvedValue({
    granted: true,
    status: PermissionStatus.GRANTED,
    canAskAgain: true,
    expires: 'never',
  });
  jest.mocked(getLastKnownPositionAsync).mockResolvedValue(null);
});

afterEach(() => {
  jest.useRealTimers();
});

it('gives up on a fix that never comes, so the person can pick by hand', async () => {
  jest.mocked(getCurrentPositionAsync).mockReturnValue(new Promise(() => undefined));
  const result = locatePhone();
  await jest.advanceTimersByTimeAsync(12_000);
  await expect(result).resolves.toEqual({ kind: 'unavailable' });
});

it('asks for a last known position no older than ten minutes', async () => {
  jest.mocked(getLastKnownPositionAsync).mockResolvedValue({
    coords: {
      latitude: 35.56,
      longitude: 45.43,
      altitude: null,
      accuracy: 3000,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: 0,
  });
  await expect(locatePhone()).resolves.toEqual({
    kind: 'found',
    point: { lat: 35.56, lng: 45.43 },
  });
  expect(getLastKnownPositionAsync).toHaveBeenCalledWith({ maxAge: 600_000 });
});
