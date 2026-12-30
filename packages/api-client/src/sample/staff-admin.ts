import {
  type InviteStaffRequest,
  type ReorderHomeSectionsRequest,
  type SaveHomeSectionRequest,
  type StaffHomeSection,
  type StaffMember,
  type UpdateStaffRequest,
  inviteStaffRequestSchema,
  keepsAnOwner,
  reorderHomeSectionsRequestSchema,
  saveHomeSectionRequestSchema,
  updateStaffRequestSchema,
} from '@uplink/contracts';
import type { StaffApi } from '../port.ts';
import { sampleAreasApi } from './staff-areas.ts';
import { sampleSettingsApi } from './staff-settings.ts';
import {
  type SampleStore,
  answer,
  notFound,
  parseInput,
  record,
  sampleError,
  upsert,
} from './store.ts';

const saveSection = (store: SampleStore, id: string | null, request: SaveHomeSectionRequest) => {
  const { version, section } = parseInput(saveHomeSectionRequestSchema, request);
  const known = new Set(store.state.listings.map((listing) => listing.id));
  if (!section.itemIds.every((itemId) => known.has(itemId)))
    throw notFound('A house in the section');
  const sections = store.state.homeSections;
  const { items, saved } = upsert(sections, id, version, (current) => ({
    ...section,
    id: current?.id ?? store.newId('section'),
    sortOrder: current?.sortOrder ?? sections.length,
    version: current ? current.version + 1 : 1,
    updatedAt: store.now().toISOString(),
  }));
  store.state.homeSections = items;
  record(store, {
    action: id === null ? 'create' : 'update',
    entity: 'home_section',
    entityId: saved.id,
    entityLabel: saved.title.ckb,
    changes: [],
  });
  return saved;
};

const reorderSections = (store: SampleStore, request: ReorderHomeSectionsRequest) => {
  const { ids } = parseInput(reorderHomeSectionsRequestSchema, request);
  const sections = store.state.homeSections;
  const isEverySection =
    ids.length === sections.length && sections.every(({ id }) => ids.includes(id));
  if (!isEverySection)
    throw sampleError('VALIDATION_FAILED', 'The new order must list every section once.');
  const updatedAt = store.now().toISOString();
  store.state.homeSections = sections.map((section): StaffHomeSection => ({
    ...section,
    sortOrder: ids.indexOf(section.id),
    version: section.version + 1,
    updatedAt,
  }));
  for (const section of sections) {
    const after = ids.indexOf(section.id);
    if (after === section.sortOrder) continue;
    record(store, {
      action: 'update',
      entity: 'home_section',
      entityId: section.id,
      entityLabel: section.title.ckb,
      changes: [{ field: 'sortOrder', before: section.sortOrder, after }],
    });
  }
  return [...store.state.homeSections].sort((a, b) => a.sortOrder - b.sortOrder);
};

const inviteStaff = (store: SampleStore, request: InviteStaffRequest): StaffMember => {
  const invite = parseInput(inviteStaffRequestSchema, request);
  const email = invite.email.toLowerCase();
  if (store.state.team.some((member) => member.email.toLowerCase() === email)) {
    throw sampleError('VALIDATION_FAILED', 'Someone on the team already has this email.');
  }
  const member: StaffMember = {
    ...invite,
    id: store.newId('staff'),
    isActive: true,
    hasTotp: false,
    lastActiveAt: null,
    version: 1,
    createdAt: store.now().toISOString(),
    isSample: true,
  };
  store.state.team = [...store.state.team, member];
  record(store, {
    action: 'create',
    entity: 'staff',
    entityId: member.id,
    entityLabel: member.name,
    changes: [],
  });
  return member;
};

const updateStaff = (store: SampleStore, id: string, request: UpdateStaffRequest): StaffMember => {
  const { version, role, isActive } = parseInput(updateStaffRequestSchema, request);
  const before = store.state.team.find((member) => member.id === id);
  const { items, saved } = upsert(store.state.team, id, version, (current) => {
    if (!current) throw notFound('The team member');
    return { ...current, role, isActive, version: current.version + 1 };
  });
  if (!keepsAnOwner(store.state.team, id, { role, isActive })) {
    throw sampleError('VALIDATION_FAILED', 'The team needs an active owner.');
  }
  store.state.team = items;
  record(store, {
    action: 'update',
    entity: 'staff',
    entityId: id,
    entityLabel: saved.name,
    changes: [
      { field: 'role', before: before?.role ?? null, after: role },
      { field: 'isActive', before: before?.isActive ?? null, after: isActive },
    ].filter((change) => change.before !== change.after),
  });
  return saved;
};

/**
 * Sends nothing: the samples have no inboxes. Refuses what the API refuses: anyone but an owner,
 * oneself, a turned-off member and a sample row (so, in the samples, everyone).
 */
const sendPasswordLink = (store: SampleStore, id: string): void => {
  if (store.actor.role !== 'owner') {
    throw sampleError('FORBIDDEN', 'Only an owner can send a set-password link.');
  }
  const member = store.state.team.find((candidate) => candidate.id === id);
  if (!member) throw notFound('The team member');
  if (member.id === store.actor.id || !member.isActive || member.isSample) {
    throw sampleError('STAFF_CHANGE_NOT_ALLOWED', 'This member gets no set-password link.');
  }
};

type AdminMethods =
  | 'listHomeSections'
  | 'saveHomeSection'
  | 'reorderHomeSections'
  | 'listAreas'
  | 'createArea'
  | 'updateArea'
  | 'setAreaArchived'
  | 'listTeam'
  | 'inviteStaff'
  | 'updateStaff'
  | 'sendPasswordLink'
  | 'getSettings'
  | 'updateSettings';

export const sampleAdminApi = (store: SampleStore): Pick<StaffApi, AdminMethods> => ({
  listHomeSections: (options) =>
    answer(store, options, () =>
      [...store.state.homeSections].sort((a, b) => a.sortOrder - b.sortOrder),
    ),
  saveHomeSection: (id, request, options) =>
    answer(store, options, () => saveSection(store, id, request)),
  reorderHomeSections: (request, options) =>
    answer(store, options, () => reorderSections(store, request)),
  ...sampleAreasApi(store),
  listTeam: (options) => answer(store, options, () => store.state.team),
  inviteStaff: (request, options) => answer(store, options, () => inviteStaff(store, request)),
  updateStaff: (id, request, options) =>
    answer(store, options, () => updateStaff(store, id, request)),
  sendPasswordLink: (id, options) =>
    answer(store, options, () => {
      sendPasswordLink(store, id);
    }),
  ...sampleSettingsApi(store),
});
