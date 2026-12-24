import { createSampleApi } from '@uplink/api-client/sample';
import { sampleAreaId } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { areaOptions } from './area-options';

const archivedAnkawa = async () => {
  const api = createSampleApi();
  await api.staff.setAreaArchived(sampleAreaId('ankawa'), { version: 1, archived: true });
  return api.staff.listAreas({});
};

describe('areaOptions', () => {
  it('offers cities and neighbourhoods, never governorates', async () => {
    const options = areaOptions(await createSampleApi().staff.listAreas({}), 'en', undefined);
    expect(options.some(({ label }) => label === 'Ankawa · Erbil')).toBe(true);
    expect(options.some(({ label }) => label.includes('Governorate'))).toBe(false);
  });

  it('leaves out archived areas, but keeps the one the house is in', async () => {
    const areas = await archivedAnkawa();
    const ids = (keep: string | undefined) =>
      areaOptions(areas, 'en', keep).map(({ value }) => value);
    expect(ids(undefined)).not.toContain(sampleAreaId('ankawa'));
    expect(ids(sampleAreaId('ankawa'))).toContain(sampleAreaId('ankawa'));
  });
});
