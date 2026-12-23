import { EMPTY_FILTERS } from './filters';
import { priceScale, SIZE_SCALE, toBounds, toRange } from './scales';

describe('scales', () => {
  it('has a track per deal and rent period, and none while they would mix', () => {
    const sale = priceScale({ ...EMPTY_FILTERS, deal: 'sale' });
    const monthly = priceScale({ ...EMPTY_FILTERS, deal: 'rent', rentPeriod: 'monthly' });
    const yearly = priceScale({ ...EMPTY_FILTERS, deal: 'rent', rentPeriod: 'yearly' });
    expect(monthly?.max).toBeLessThan(yearly?.max ?? 0);
    expect(yearly?.max).toBeLessThan(sale?.max ?? 0);
    expect(priceScale(EMPTY_FILTERS)).toBeUndefined();
    expect(priceScale({ ...EMPTY_FILTERS, deal: 'rent' })).toBeUndefined();
  });

  it('reads the ends of the track as no limit', () => {
    const { min, max } = SIZE_SCALE;
    expect(toBounds([min, max], SIZE_SCALE)).toBeUndefined();
    expect(toBounds([100, max], SIZE_SCALE)).toEqual({ min: 100 });
    expect(toBounds([min, 300], SIZE_SCALE)).toEqual({ max: 300 });
    expect(toBounds([100, 300], SIZE_SCALE)).toEqual({ min: 100, max: 300 });
  });

  it('places stored limits on the track, clamped to it', () => {
    expect(toRange(undefined, SIZE_SCALE)).toEqual([SIZE_SCALE.min, SIZE_SCALE.max]);
    expect(toRange({ min: 100 }, SIZE_SCALE)).toEqual([100, SIZE_SCALE.max]);
    expect(toRange({ max: 5_000 }, SIZE_SCALE)).toEqual([SIZE_SCALE.min, SIZE_SCALE.max]);
  });
});
