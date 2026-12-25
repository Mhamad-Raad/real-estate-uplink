// The search feature's screens load the router, gestures and the map, which tests cannot run.
jest.mock('expo-router', () => ({}));
jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('@/features/map', () => ({}));

import { applyQuick, isQuickOn, QUICK_FILTERS } from './quick-filters';

const none = { sort: 'newest' } as const;

describe('quick filters', () => {
  it('turns each shortcut on, and only that one reads as on', () => {
    for (const quick of QUICK_FILTERS) {
      const applied = applyQuick(none, quick);
      expect(isQuickOn(applied, quick)).toBe(true);
      expect(isQuickOn(none, quick)).toBe(false);
    }
  });

  it('keeps what was chosen before and swaps the deal cleanly', () => {
    const rentWithPeriod = { ...none, deal: 'rent' as const, rentPeriod: 'monthly' as const };
    const installments = applyQuick(rentWithPeriod, 'installments');
    expect(installments).toMatchObject({ deal: 'sale', payment: 'installments' });
    expect(installments.rentPeriod).toBeUndefined();
    expect(isQuickOn(installments, 'buy')).toBe(false);
    expect(applyQuick({ ...none, hasTour: true }, 'farm')).toMatchObject({
      hasTour: true,
      propertyTypes: ['farm'],
    });
  });
});
