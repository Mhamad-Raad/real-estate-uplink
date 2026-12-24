import { act, renderHook } from '@testing-library/react-native';
import { storage } from '@/lib/storage';
import {
  firstLaunchStep,
  markIntroSeen,
  storeCityId,
  useCityId,
  useFirstLaunchStep,
} from './first-launch';

beforeEach(() => {
  storage.clearAll();
});

describe('firstLaunchStep', () => {
  it('asks for the language first', () => {
    expect(firstLaunchStep({ locale: null, hasSeenIntro: true, cityId: 'c1' })).toBe('language');
  });

  it('shows the intro after the language', () => {
    expect(firstLaunchStep({ locale: 'ckb', hasSeenIntro: false, cityId: null })).toBe('intro');
  });

  it('asks for the city after the intro', () => {
    expect(firstLaunchStep({ locale: 'ar', hasSeenIntro: true, cityId: null })).toBe('city');
  });

  it('opens the app once everything is chosen', () => {
    expect(firstLaunchStep({ locale: 'en', hasSeenIntro: true, cityId: 'c1' })).toBe('app');
  });
});

describe('stored steps', () => {
  it('moves on as each step is stored', async () => {
    storage.set('locale', 'ckb');
    const { result } = await renderHook(() => useFirstLaunchStep());
    expect(result.current).toBe('intro');
    await act(() => {
      markIntroSeen();
    });
    expect(result.current).toBe('city');
    await act(() => {
      storeCityId('city-1');
    });
    expect(result.current).toBe('app');
  });

  it('treats an empty stored city as no choice', async () => {
    storage.set('cityId', '');
    const { result } = await renderHook(() => useCityId());
    expect(result.current).toBeNull();
  });
});
