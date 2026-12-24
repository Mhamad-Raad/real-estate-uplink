import { createSampleApi } from '@uplink/api-client/sample';
import { sampleAreaId } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { ALL_CITIES, cityChoices } from './use-cities';

/** The sample areas with one more city, archived. */
const withArchivedTown = async () => {
  const api = createSampleApi();
  const area = (await api.staff.listAreas({})).find(({ id }) => id === sampleAreaId('erbil'));
  if (!area) throw new Error('The samples have Erbil.');
  const { parentId, kind, name, aliases, centroid, mapView } = area;
  const town = await api.staff.saveArea(null, {
    area: { parentId, kind, name: { ...name, en: 'Old Town' }, aliases, centroid, mapView },
  });
  await api.staff.setAreaArchived(town.id, { version: 1, archived: true });
  return { areas: await api.staff.listAreas({}), townId: town.id };
};

describe('cityChoices', () => {
  it('offers cities only, without archived ones except the one shown', async () => {
    const { areas, townId } = await withArchivedTown();
    const ids = (shown: string | null) => cityChoices(areas, 'en', { shown }).map(({ id }) => id);
    expect(ids(null)).toContain(sampleAreaId('erbil'));
    expect(ids(null)).not.toContain(townId);
    expect(ids(townId)).toContain(townId);
    expect(cityChoices(areas, 'en', ALL_CITIES).map(({ id }) => id)).toContain(townId);
    expect(areas.filter(({ kind }) => kind === 'city')).toHaveLength(ids(townId).length);
  });
});
