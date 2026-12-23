import {
  type ArchiveAreaRequest,
  type AreaKind,
  type AreaWrite,
  type SaveAreaRequest,
  type StaffArea,
  type StaffAreaQuery,
  archiveAreaRequestSchema,
  cityIdOf,
  isInBbox,
  saveAreaRequestSchema,
  staffAreaQuerySchema,
} from '@uplink/contracts';
import type { StaffApi } from '../port.ts';
import {
  type SampleStore,
  answer,
  checkVersion,
  notFound,
  parseInput,
  record,
  sampleError,
  upsert,
} from './store.ts';

/** Cities sit in governorates, neighbourhoods in cities. */
const PARENT_KIND: Readonly<Record<AreaKind, AreaKind | null>> = {
  governorate: null,
  city: 'governorate',
  neighborhood: 'city',
};

const refuse = (message: string) => sampleError('VALIDATION_FAILED', message);

const isReadyCity = (area: AreaWrite) =>
  area.kind === 'city' && area.centroid !== null && area.mapView !== null;

/** Where an area may sit and what it may hold, as the API's area rules say. */
const checkPlacement = (store: SampleStore, area: AreaWrite, current: StaffArea | undefined) => {
  const parent = store.state.areas.find(({ id }) => id === area.parentId);
  if (area.parentId !== null && parent === undefined) throw refuse('The parent area is not there.');
  if ((parent?.kind ?? null) !== PARENT_KIND[area.kind]) {
    throw refuse(`A ${area.kind} cannot sit there.`);
  }
  // An archived area may stay in its archived parent; an active one needs an active parent.
  if (parent && parent.archivedAt !== null && (current?.archivedAt ?? null) === null) {
    throw refuse('An archived area takes no new areas.');
  }
  if (area.mapView !== null && area.kind !== 'city') throw refuse('Only a city has a map view.');
  if (area.centroid !== null && area.mapView !== null) {
    if (!isInBbox(area.centroid, area.mapView.bounds)) {
      throw refuse('The centre lies outside the map view.');
    }
  }
};

/** An area with areas, houses or submissions inside keeps its kind; a city on offer stays ready. */
const checkUpdate = (store: SampleStore, current: StaffArea, area: AreaWrite) => {
  const { areas, listings, submissions, settings } = store.state;
  const id = current.id;
  const inUse =
    areas.some(({ parentId }) => parentId === id) ||
    listings.some(({ areaId }) => areaId === id) ||
    submissions.some(({ areaId }) => areaId === id);
  if (current.kind !== area.kind && inUse) throw refuse('An area in use keeps its kind.');
  if (current.parentId !== area.parentId && inUse) throw refuse('An area in use keeps its parent.');
  if (settings.cityIds.includes(id) && !isReadyCity(area)) {
    throw refuse('A city on offer keeps its centre and map view.');
  }
};

const saveArea = (store: SampleStore, id: string | null, request: SaveAreaRequest): StaffArea => {
  const { version, area } = parseInput(saveAreaRequestSchema, request);
  const current = store.state.areas.find((item) => item.id === id);
  if (id !== null && !current) throw notFound('The area');
  if (current) checkVersion(current, version ?? 0);
  checkPlacement(store, area, current);
  if (current) checkUpdate(store, current, area);
  const { items, saved } = upsert(store.state.areas, id, version, (found) => ({
    ...area,
    id: found?.id ?? store.newId('area'),
    archivedAt: found?.archivedAt ?? null,
    version: found ? found.version + 1 : 1,
    updatedAt: store.now().toISOString(),
  }));
  store.state.areas = items;
  record(store, {
    action: id === null ? 'create' : 'update',
    entity: 'area',
    entityId: saved.id,
    entityLabel: saved.name.ckb,
    changes: [],
  });
  return saved;
};

const checkArchive = (store: SampleStore, current: StaffArea, archived: boolean) => {
  const { areas, settings } = store.state;
  if (archived) {
    if (areas.some((item) => item.parentId === current.id && item.archivedAt === null)) {
      throw refuse('Archive the areas inside it first.');
    }
    if (settings.cityIds.includes(current.id)) {
      throw refuse('Take the city off the cities on offer first.');
    }
    return;
  }
  const parent = areas.find((item) => item.id === current.parentId);
  if (parent && parent.archivedAt !== null) throw refuse('Bring back the area around it first.');
};

/** Archives an area or brings it back; asking for the state it is in changes nothing. */
const archiveArea = (store: SampleStore, id: string, request: ArchiveAreaRequest): StaffArea => {
  const { version, archived } = parseInput(archiveAreaRequestSchema, request);
  const current = store.state.areas.find((item) => item.id === id);
  if (!current) throw notFound('The area');
  checkVersion(current, version);
  if ((current.archivedAt !== null) === archived) return current;
  checkArchive(store, current, archived);
  const at = store.now().toISOString();
  const { items, saved } = upsert(store.state.areas, id, version, (found) => ({
    ...current,
    archivedAt: archived ? at : null,
    version: (found ?? current).version + 1,
    updatedAt: at,
  }));
  store.state.areas = items;
  record(store, {
    action: 'update',
    entity: 'area',
    entityId: id,
    entityLabel: saved.name.ckb,
    changes: [{ field: 'archived', before: !archived, after: archived }],
  });
  return saved;
};

const listAreas = (store: SampleStore, query: StaffAreaQuery): StaffArea[] => {
  const { cityId } = parseInput(staffAreaQuerySchema, query);
  const { areas } = store.state;
  if (cityId === undefined) return areas;
  const byId = new Map(areas.map((area) => [area.id, area]));
  if (byId.get(cityId)?.kind !== 'city') throw notFound('The city');
  return areas.filter(({ id }) => cityIdOf(id, byId) === cityId);
};

export const sampleAreasApi = (
  store: SampleStore,
): Pick<StaffApi, 'listAreas' | 'saveArea' | 'setAreaArchived'> => ({
  listAreas: (query, options) => answer(store, options, () => listAreas(store, query)),
  saveArea: (id, request, options) => answer(store, options, () => saveArea(store, id, request)),
  setAreaArchived: (id, request, options) =>
    answer(store, options, () => archiveArea(store, id, request)),
});
