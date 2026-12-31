import { sampleAreaId } from '@uplink/contracts/samples';
import { filtersIn } from './filter-store';
import { EMPTY_FILTERS } from './filters';

const slemani = sampleAreaId('slemani');
const erbil = sampleAreaId('erbil');
const picked = {
  ...EMPTY_FILTERS,
  deal: 'rent' as const,
  areaIds: [sampleAreaId('sarchnar')],
  bbox: { west: 45.4, south: 35.5, east: 45.5, north: 35.6 },
};

describe('filtersIn', () => {
  it('keeps the areas in the city they were picked in', () => {
    expect(filtersIn(picked, slemani, slemani).areaIds).toEqual([sampleAreaId('sarchnar')]);
    expect(filtersIn(picked, null, slemani).areaIds).toEqual([sampleAreaId('sarchnar')]);
  });

  it('drops them in another city and keeps every other filter', () => {
    const inErbil = filtersIn(picked, slemani, erbil);
    expect(inErbil.areaIds).toBeUndefined();
    expect(inErbil.bbox).toBeUndefined();
    expect(inErbil.deal).toBe('rent');
  });
});
