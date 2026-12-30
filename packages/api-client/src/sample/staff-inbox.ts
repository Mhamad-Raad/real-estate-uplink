import {
  type ActivityQuery,
  type StaffLead,
  type StaffLeadQuery,
  type StaffSubmission,
  type StaffSubmissionQuery,
  type UpdateLeadRequest,
  type UpdateSubmissionRequest,
  activityQuerySchema,
  nextSubmissionStatuses,
  staffLeadQuerySchema,
  staffLeadSchema,
  staffSubmissionQuerySchema,
  staffSubmissionSchema,
  updateLeadRequestSchema,
  updateSubmissionRequestSchema,
} from '@uplink/contracts';
import type { StaffApi } from '../port.ts';
import {
  type SampleStore,
  answer,
  checkAssignee,
  checkVersion,
  notFound,
  paginate,
  parseInput,
  record,
  sampleError,
} from './store.ts';

const newestFirst = <Item extends { readonly createdAt: string }>(items: readonly Item[]) =>
  [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

const findSubmission = (store: SampleStore, id: string) => {
  const submission = store.state.submissions.find((item) => item.id === id);
  if (!submission) throw notFound('The submission');
  return submission;
};

const listSubmissions = (store: SampleStore, query: StaffSubmissionQuery) => {
  const { status, assignedTo } = parseInput(staffSubmissionQuerySchema, query);
  return newestFirst(
    store.state.submissions.filter(
      (item) =>
        (status === undefined || item.status === status) &&
        (assignedTo === undefined || item.assignedTo === assignedTo),
    ),
  );
};

const updateSubmission = (store: SampleStore, id: string, request: UpdateSubmissionRequest) => {
  const { version, status, rejectReason, assignedTo, listingId } = parseInput(
    updateSubmissionRequestSchema,
    request,
  );
  const current = findSubmission(store, id);
  checkVersion(current, version);
  if (status !== current.status && !nextSubmissionStatuses(current.status).includes(status)) {
    throw sampleError('VALIDATION_FAILED', `A ${current.status} submission cannot be ${status}.`);
  }
  checkAssignee(store, assignedTo, current.assignedTo);
  if (listingId !== null && !store.state.listings.some((listing) => listing.id === listingId)) {
    throw notFound('The house');
  }
  // Parsing again checks the result: a reason only for a rejection, a house for a conversion.
  const saved: StaffSubmission = parseInput(staffSubmissionSchema, {
    ...current,
    status,
    rejectReason,
    listingId,
    assignedTo,
    version: version + 1,
    updatedAt: store.now().toISOString(),
  });
  store.state.submissions = store.state.submissions.map((item) => (item.id === id ? saved : item));
  record(store, {
    action: 'update',
    entity: 'submission',
    entityId: id,
    entityLabel: saved.reference,
    changes: [
      { field: 'status', before: current.status, after: status },
      { field: 'assignedTo', before: current.assignedTo, after: assignedTo },
      { field: 'listingId', before: current.listingId, after: listingId },
    ].filter((change) => change.before !== change.after),
  });
  return saved;
};

const findLead = (store: SampleStore, id: string) => {
  const lead = store.state.leads.find((item) => item.id === id);
  if (!lead) throw notFound('The lead');
  return lead;
};

const listLeads = (store: SampleStore, query: StaffLeadQuery) => {
  const { status, channel, assignedTo, listingId } = parseInput(staffLeadQuerySchema, query);
  return newestFirst(
    store.state.leads.filter(
      (lead) =>
        (status === undefined || lead.status === status) &&
        (channel === undefined || lead.channel === channel) &&
        (assignedTo === undefined || lead.assignedTo === assignedTo) &&
        (listingId === undefined || lead.listing.id === listingId),
    ),
  );
};

const updateLead = (store: SampleStore, id: string, request: UpdateLeadRequest) => {
  const { version, status, assignedTo, notes } = parseInput(updateLeadRequestSchema, request);
  const current = findLead(store, id);
  checkVersion(current, version);
  checkAssignee(store, assignedTo, current.assignedTo);
  const saved: StaffLead = parseInput(staffLeadSchema, {
    ...current,
    status,
    assignedTo,
    notes: notes ?? undefined,
    version: version + 1,
    updatedAt: store.now().toISOString(),
  });
  store.state.leads = store.state.leads.map((item) => (item.id === id ? saved : item));
  record(store, {
    action: current.assignedTo === assignedTo ? 'update' : 'assign',
    entity: 'lead',
    entityId: id,
    entityLabel: saved.listing.code,
    changes: [
      { field: 'status', before: current.status, after: status },
      { field: 'assignedTo', before: current.assignedTo, after: assignedTo },
      { field: 'notes', before: current.notes ?? null, after: notes },
    ].filter((change) => change.before !== change.after),
  });
  return saved;
};

const listActivity = (store: SampleStore, query: ActivityQuery) => {
  const { entity, entityId, actorId } = parseInput(activityQuerySchema, query);
  return [...store.state.activity]
    .filter(
      (entry) =>
        (entity === undefined || entry.entity === entity) &&
        (entityId === undefined || entry.entityId === entityId) &&
        (actorId === undefined || entry.actor.id === actorId),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
};

type InboxMethods =
  | 'listSubmissions'
  | 'getSubmission'
  | 'updateSubmission'
  | 'listLeads'
  | 'getLead'
  | 'updateLead'
  | 'listActivity';

export const sampleInboxApi = (store: SampleStore): Pick<StaffApi, InboxMethods> => ({
  listSubmissions: (query, page, options) =>
    answer(store, options, () => paginate(listSubmissions(store, query), page)),
  getSubmission: (id, options) => answer(store, options, () => findSubmission(store, id)),
  updateSubmission: (id, request, options) =>
    answer(store, options, () => updateSubmission(store, id, request)),
  listLeads: (query, page, options) =>
    answer(store, options, () => paginate(listLeads(store, query), page)),
  getLead: (id, options) => answer(store, options, () => findLead(store, id)),
  updateLead: (id, request, options) =>
    answer(store, options, () => updateLead(store, id, request)),
  listActivity: (query, page, options) =>
    answer(store, options, () => paginate(listActivity(store, query), page)),
});
