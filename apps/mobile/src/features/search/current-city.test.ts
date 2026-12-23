import { sampleAreaId } from '@uplink/contracts/samples';
import { useCityChoice } from './current-city';
import { useFilterStore } from './filter-store';
import { EMPTY_FILTERS } from './filters';

describe('useCityChoice', () => {
  it('drops the picked areas when the city changes, since they belong to the old one', () => {
    useFilterStore.setState({
      filters: { ...EMPTY_FILTERS, deal: 'rent', areaIds: [sampleAreaId('sarchnar')] },
    });
    useCityChoice.getState().chooseCity(sampleAreaId('slemani'));
    useFilterStore.setState({
      filters: { ...useFilterStore.getState().filters, areaIds: [sampleAreaId('sarchnar')] },
    });
    // The same city again keeps them.
    useCityChoice.getState().chooseCity(sampleAreaId('slemani'));
    expect(useFilterStore.getState().filters.areaIds).toEqual([sampleAreaId('sarchnar')]);
    useCityChoice.getState().chooseCity(sampleAreaId('erbil'));
    expect(useFilterStore.getState().filters.areaIds).toBeUndefined();
    expect(useFilterStore.getState().filters.deal).toBe('rent');
    expect(useCityChoice.getState().cityId).toBe(sampleAreaId('erbil'));
  });
});
