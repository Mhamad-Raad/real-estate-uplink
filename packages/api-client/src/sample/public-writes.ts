import {
  type CreateLeadRequest,
  type CreateLeadResponse,
  type CreateSubmissionRequest,
  type CreateSubmissionResponse,
  type StaffLead,
  type StaffSubmission,
  createLeadRequestSchema,
  createSubmissionRequestSchema,
  idempotencyKeySchema,
  isPublicStatus,
  submissionDetailsSchema,
} from '@uplink/contracts';
import type { PublicApi } from '../port.ts';
import { type SampleStore, answer, checkPlace, notFound, parseInput } from './store.ts';

const createLead = (
  store: SampleStore,
  request: CreateLeadRequest,
  key: string,
): CreateLeadResponse => {
  const { state } = store;
  const idempotencyKey = parseInput(idempotencyKeySchema, key);
  const earlier = state.leadKeys.get(idempotencyKey);
  if (earlier) return earlier;
  const lead = parseInput(createLeadRequestSchema, request);
  const listing = state.listings.find(({ code }) => code === lead.listingCode);
  if (!listing || !isPublicStatus(listing.status)) throw notFound(`The house ${lead.listingCode}`);
  const at = store.now().toISOString();
  const contact =
    lead.channel === 'callback'
      ? { name: lead.name, phone: lead.phone, preferredTime: lead.preferredTime }
      : {};
  const created: StaffLead = {
    channel: lead.channel,
    locale: lead.locale,
    ...contact,
    id: store.newId('lead'),
    listing: { id: listing.id, code: listing.code, title: listing.title },
    status: 'new',
    assignedTo: null,
    version: 1,
    createdAt: at,
    updatedAt: at,
    isSample: true,
  };
  state.leads = [created, ...state.leads];
  const response: CreateLeadResponse = { received: true };
  state.leadKeys.set(idempotencyKey, response);
  return response;
};

const nextReference = (submissions: readonly StaffSubmission[]) => {
  const highest = Math.max(0, ...submissions.map(({ reference }) => Number(reference.slice(4))));
  return `SUB-${String(highest + 1).padStart(4, '0')}`;
};

const createSubmission = (
  store: SampleStore,
  request: CreateSubmissionRequest,
  key: string,
): CreateSubmissionResponse => {
  const { state } = store;
  const idempotencyKey = parseInput(idempotencyKeySchema, key);
  const earlier = state.submissionKeys.get(idempotencyKey);
  if (earlier) return earlier;
  // The second parse only drops the consent tick; the stored record keeps its time instead.
  const submission = parseInput(
    submissionDetailsSchema,
    parseInput(createSubmissionRequestSchema, request),
  );
  checkPlace(store, submission.areaId, { keep: null, onOffer: true });
  const at = store.now().toISOString();
  const reference = nextReference(state.submissions);
  state.submissions = [
    {
      ...submission,
      id: store.newId('submission'),
      reference,
      consentAt: at,
      status: 'new',
      listingId: null,
      assignedTo: null,
      photos: [],
      version: 1,
      createdAt: at,
      updatedAt: at,
      isSample: true,
    },
    ...state.submissions,
  ];
  const response: CreateSubmissionResponse = { reference };
  state.submissionKeys.set(idempotencyKey, response);
  return response;
};

export const publicWrites = (
  store: SampleStore,
): Pick<PublicApi, 'createLead' | 'createSubmission'> => ({
  createLead: (request, { idempotencyKey, signal }) =>
    answer(store, { ...(signal && { signal }) }, () => createLead(store, request, idempotencyKey)),
  createSubmission: (request, { idempotencyKey, signal }) =>
    answer(store, { ...(signal && { signal }) }, () =>
      createSubmission(store, request, idempotencyKey),
    ),
});
