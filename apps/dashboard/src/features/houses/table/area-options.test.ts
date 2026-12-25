import { pickText } from '@uplink/contracts';
import { createSamples, sampleAreaId } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { cityOptions, neighbourhoodOptions, placeLabel } from './area-options';

const { areas } = createSamples();
const byId = new Map(areas.map((area) => [area.id, area]));
const join = (area: string, city: string) => `${area} / ${city}`;

describe('area options for the filters', () => {
  it('lists the cities by name in the language on screen', () => {
    const labels = cityOptions(areas, 'en').map(({ label }) => label);
    expect(labels).toEqual(['Erbil', 'Slemani']);
  });

  it('lists only the chosen city’s neighbourhoods, and none before a city is picked', () => {
    expect(neighbourhoodOptions(areas, undefined, 'en')).toEqual([]);
    const slemani = sampleAreaId('slemani');
    const options = neighbourhoodOptions(areas, slemani, 'ckb');
    expect(options.length).toBeGreaterThan(0);
    for (const { value } of options) {
      expect(byId.get(value)?.kind).toBe('neighborhood');
      expect(byId.get(value)?.parentId).toBe(slemani);
    }
  });

  it('names a house’s place as its neighbourhood and city, or the city alone', () => {
    const neighbourhood = areas.find(({ kind }) => kind === 'neighborhood');
    const city = areas.find(({ id }) => id === neighbourhood?.parentId);
    if (neighbourhood === undefined || city === undefined) throw new Error('Samples have areas.');
    expect(placeLabel(neighbourhood.id, byId, 'en', join)).toBe(
      `${pickText(neighbourhood.name, 'en')} / ${pickText(city.name, 'en')}`,
    );
    expect(placeLabel(city.id, byId, 'en', join)).toBe(pickText(city.name, 'en'));
    expect(placeLabel('missing', byId, 'en', join)).toBe('');
  });
});
