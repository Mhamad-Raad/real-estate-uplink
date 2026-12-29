import {
  type ArchiveAreaRequest,
  type AreaKind,
  type AreaWrite,
  type CreateAreaRequest,
  type StaffArea,
  type StaffAreaQuery,
  type UpdateAreaRequest,
  archiveAreaRequestSchema,
  cityIdOf,
  createAreaRequestSchema,
  isInBbox,
  staffAreaQuerySchema,
  updateAreaRequestSchema,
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

/** The rule names the API sends in `details.rule`, so screens pick the same words for both. */
type AreaRule =
  | 'parent_missing'
  | 'parent_kind'
  | 'parent_archived'
  | 'map_view_city_only'
  | 'center_outside_map'
  | 'kind_locked'
  | 'parent_locked'
  | 'has_active_children'
  | 'offered_city';

const refuse = (rule: AreaRule, message: string) =>
  sampleError('VALIDATION_FAILED', message, { rule });

const isReadyCity = (area: AreaWrite) =>
  area.kind === 'city' && area.centroid !== null && area.mapView !== null;

/** Where an area may sit and what it may hold, as the API's area rules say. */
const checkPlacement = (store: SampleStore, area: AreaWrite, current: StaffArea | undefined) => {
  const parent = store.state.areas.find(({ id }) => id === area.parentId);
  if (area.parentId !== null && parent === undefined)
    throw refuse('parent_missing', 'The parent area is not there.');
  if ((parent?.kind ?? null) !== PARENT_KIND[area.kind]) {
    throw refuse('parent_kind', `A ${area.kind} cannot sit there.`);
  }
  // An archived area may stay in its archived parent; an active one needs an active parent.
  if (parent && parent.archivedAt !== null && (current?.archivedAt ?? null) === null) {
    throw refuse('parent_archived', 'An archived area takes no new areas.');
  }
  if (area.mapView !== null && area.kind !== 'city')
    throw refuse('map_view_city_only', 'Only a city has a map view.');
  if (area.centroid !== null && area.mapView !== null) {
    if (!isInBbox(area.centroid, area.mapView.bounds)) {
      throw refuse('center_outside_map', 'The centre lies outside the map view.');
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
  if (current.kind !== area.kind && inUse)
    throw refuse('kind_locked', 'An area in use keeps its kind.');
  if (current.parentId !== area.parentId && inUse)
    throw refuse('parent_locked', 'An area in use keeps its parent.');
  if (settings.cityIds.includes(id) && !isReadyCity(area)) {
    throw refuse('offered_city', 'A city on offer keeps its centre and map view.');
  }
};

const saveArea = (
  store: SampleStore,
  current: StaffArea | undefined,
  version: number | undefined,
  area: AreaWrite,
): StaffArea => {
  if (current) checkVersion(current, version ?? 0);
  checkPlacement(store, area, current);
  if (current) checkUpdate(store, current, area);
  const id = current?.id ?? null;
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

const createArea = (store: SampleStore, request: CreateAreaRequest) =>
  saveArea(store, undefined, undefined, parseInput(createAreaRequestSchema, request).area);

const updateArea = (store: SampleStore, id: string, request: UpdateAreaRequest) => {
  const { version, area } = parseInput(updateAreaRequestSchema, request);
  const current = store.state.areas.find((item) => item.id === id);
  if (!current) throw notFound('The area');
  return saveArea(store, current, version, area);
};

const checkArchive = (store: SampleStore, current: StaffArea, archived: boolean) => {
  const { areas, settings } = store.state;
  if (archived) {
    if (areas.some((item) => item.parentId === current.id && item.archivedAt === null)) {
      throw refuse('has_active_children', 'Archive the areas inside it first.');
    }
    if (settings.cityIds.includes(current.id)) {
      throw refuse('offered_city', 'Take the city off the cities on offer first.');
    }
    return;
  }
  const parent = areas.find((item) => item.id === current.parentId);
  if (parent && parent.archivedAt !== null)
    throw refuse('parent_archived', 'Bring back the area around it first.');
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
): Pick<StaffApi, 'listAreas' | 'createArea' | 'updateArea' | 'setAreaArchived'> => ({
  listAreas: (query, options) => answer(store, options, () => listAreas(store, query)),
  createArea: (request, options) => answer(store, options, () => createArea(store, request)),
  updateArea: (id, request, options) =>
    answer(store, options, () => updateArea(store, id, request)),
  setAreaArchived: (id, request, options) =>
    answer(store, options, () => archiveArea(store, id, request)),
});
