import { EMPTY_FILTERS } from './filters';
import { priceScale, SIZE_SCALE, toBounds, toRange } from './scales';

describe('scales', () => {
  it('uses a rent track for rent and a sale track otherwise', () => {
    const sale = priceScale(EMPTY_FILTERS);
    const rent = priceScale({ ...EMPTY_FILTERS, deal: 'rent' });
    const yearly = priceScale({ ...EMPTY_FILTERS, deal: 'rent', rentPeriod: 'yearly' });
    expect(rent.max).toBeLessThan(yearly.max);
    expect(yearly.max).toBeLessThan(sale.max);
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
