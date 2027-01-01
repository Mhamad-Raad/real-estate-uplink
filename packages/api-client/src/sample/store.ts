import {
  type ActivityEntry,
  type ApiErrorCode,
  type CreateLeadResponse,
  type CreateSubmissionResponse,
  type Page,
  type PageRequest,
  type PresentContext,
  type PriceChange,
  type StaffArea,
  type StaffHomeSection,
  type StaffLead,
  type StaffListing,
  type StaffMedia,
  type StaffMember,
  type StaffRole,
  type StaffSettings,
  type StaffSubmission,
  type StaffTour,
  type TourImport,
  cityIdOf,
  pageRequestSchema,
} from '@uplink/contracts';
import { SAMPLE_SETTINGS_ID, type Samples, sampleId } from '@uplink/contracts/samples';
import type { Pano2vrTour } from '@uplink/pano2vr';
import type { z } from 'zod';
import { UplinkApiError } from '../errors.ts';
import type { CallOptions } from '../port.ts';
import { type KeptHistory, startingHistory } from './starting-history.ts';

/** A file sent to the sample API: what arrived of it, and how often it was looked at since. */
export type SampleUpload = {
  readonly media: StaffMedia;
  readonly parts: ReadonlyMap<number, Blob>;
  readonly looks: number;
};

export type SampleTourImport = {
  readonly tourImport: TourImport;
  readonly panoXml: string;
  readonly folder: Pano2vrTour;
};

export type SentListing = { readonly sent: string } & (
  { readonly id: string } | { readonly refusal: UplinkApiError }
);

/** Everything the sample API holds. Records are replaced on write, never changed in place. */
export type SampleState = {
  areas: StaffArea[];
  listings: StaffListing[];
  tours: StaffTour[];
  /** What customers see of each published tour, by house, whatever its draft is now. */
  readonly publishedTours: Map<string, StaffTour>;
  /** The one import of each house, by house. */
  readonly tourImports: Map<string, SampleTourImport>;
  hotScores: ReadonlyMap<string, number>;
  homeSections: StaffHomeSection[];
  team: StaffMember[];
  leads: StaffLead[];
  submissions: StaffSubmission[];
  activity: ActivityEntry[];
  /** Newest change first, every house together. */
  priceHistory: { readonly listingId: string; readonly change: PriceChange }[];
  /** What changed on each house, newest first. */
  listingHistory: KeptHistory[];
  settings: StaffSettings;
  /** Files sent to this copy; the samples' own photos and agreements are not here. */
  readonly uploads: Map<string, SampleUpload>;
  readonly leadKeys: Map<string, CreateLeadResponse>;
  readonly submissionKeys: Map<string, CreateSubmissionResponse>;
  /** What each key was sent with: a retry gets the house as it is now, or the same refusal. */
  readonly listingKeys: Map<string, SentListing>;
};

export type SampleRuntime = { latencyMs: number; failure: ApiErrorCode | null };

export type SampleStore = {
  readonly state: SampleState;
  readonly runtime: SampleRuntime;
  readonly now: () => Date;
  /** The staff member the dashboard acts as. */
  readonly actor: StaffMember;
  /** A fresh id for a new record. */
  readonly newId: (kind: string) => string;
  readonly settingsId: string;
};

const memberIn = (team: readonly StaffMember[], role: StaffRole): StaffMember => {
  const member = team.find((one) => one.role === role);
  if (!member) throw new Error(`The samples have no ${role}.`);
  return member;
};

export const createStore = (
  samples: Samples,
  runtime: SampleRuntime,
  now: () => Date,
  actAs: StaffRole = 'owner',
): SampleStore => {
  const actor = memberIn(samples.team, actAs);
  let created = 0;
  return {
    state: {
      ...samples,
      publishedTours: new Map(
        samples.tours
          .filter(({ status }) => status === 'published')
          .map((tour) => [tour.listingId, tour]),
      ),
      tourImports: new Map(),
      priceHistory: [],
      listingHistory: startingHistory(samples.listings, samples.team),
      leadKeys: new Map(),
      submissionKeys: new Map(),
      listingKeys: new Map(),
      uploads: new Map(),
    },
    runtime,
    now,
    actor,
    settingsId: SAMPLE_SETTINGS_ID,
    newId: (kind) => {
      created += 1;
      return sampleId(`${kind}:new:${String(created)}`);
    },
  };
};

/** The same data and clock, with another member at the keyboard. */
export const actingAs = (store: SampleStore, role: StaffRole): SampleStore => ({
  ...store,
  actor: memberIn(store.state.team, role),
});

export const sampleError = (
  code: ApiErrorCode,
  message: string,
  details?: Record<string, string | number | string[]>,
) => new UplinkApiError(code, message, { requestId: 'sample', ...(details && { details }) });

export const notFound = (what: string) => sampleError('NOT_FOUND', `${what} was not found.`);

/** Checks a request at the edge, as the API will. Price rule failures get their own code. */
export const parseInput = <Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
): z.output<Schema> => {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const { issues } = result.error;
  const isPrice = issues.some(({ path }) => path[0] === 'price' || path[1] === 'price');
  throw sampleError(
    isPrice ? 'LISTING_PRICE_INVALID' : 'VALIDATION_FAILED',
    'The request is not valid.',
    {
      issues: issues.map(({ path, message }) => `${path.map(String).join('.')}: ${message}`),
    },
  );
};

export type PlaceRules = {
  /** The area the record is in now: it may stay there after the area was archived. */
  readonly keep: string | null;
  /** Owner submissions come only from cities on offer. */
  readonly onOffer: boolean;
};

/**
 * Houses and submissions sit in an active city or one of its neighbourhoods, never a
 * governorate. An area that does not exist is a broken rule, as in the API (`details.rule`).
 */
export const checkPlace = (store: SampleStore, areaId: string, { keep, onOffer }: PlaceRules) => {
  const areas = new Map(store.state.areas.map((area) => [area.id, area]));
  const area = areas.get(areaId);
  if (!area) {
    throw sampleError('VALIDATION_FAILED', 'That area does not exist.', { rule: 'area_missing' });
  }
  const cityId = cityIdOf(areaId, areas);
  if (area.kind === 'governorate' || cityId === undefined) {
    throw sampleError('VALIDATION_FAILED', 'Pick a city or a neighbourhood.', {
      rule: 'area_not_in_city',
    });
  }
  if (area.archivedAt !== null && areaId !== keep) {
    throw sampleError('VALIDATION_FAILED', 'That area is archived.', { rule: 'area_archived' });
  }
  if (onOffer && !store.state.settings.cityIds.includes(cityId)) {
    throw sampleError('VALIDATION_FAILED', 'That city is not on offer.', {
      rule: 'city_not_offered',
    });
  }
};

/**
 * New work goes only to people on the team who can still sign in. Keeping the assignee a record
 * already has is fine, so switching someone off does not freeze their leads and submissions.
 */
export const checkAssignee = (
  store: SampleStore,
  staffId: string | null,
  current: string | null,
) => {
  if (staffId === null || staffId === current) return;
  if (!store.state.team.some(({ id, isActive }) => id === staffId && isActive)) {
    throw sampleError('VALIDATION_FAILED', 'Assign it to an active team member.');
  }
};

export const checkVersion = (current: { readonly version: number }, sent: number) => {
  if (current.version !== sent) {
    throw sampleError('VERSION_CONFLICT', 'Someone else saved this first.');
  }
};

const CURSOR = /^p(\d{1,6})$/;

/** Pages through a list with a cursor that only this adapter reads. */
export const paginate = <Item>(items: readonly Item[], request: PageRequest): Page<Item> => {
  const { cursor, limit } = parseInput(pageRequestSchema, request);
  const offset = cursor === undefined ? 0 : Number(CURSOR.exec(cursor)?.[1] ?? Number.NaN);
  if (!Number.isInteger(offset)) throw sampleError('VALIDATION_FAILED', 'The cursor is not valid.');
  const end = offset + limit;
  return {
    items: items.slice(offset, end),
    nextCursor: end < items.length ? `p${String(end)}` : null,
  };
};

export const wait = (ms: number, signal: AbortSignal | undefined) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('The call was cancelled.'));
      return;
    }
    const cancel = () => {
      clearTimeout(timer);
      reject(new Error('The call was cancelled.'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    signal?.addEventListener('abort', cancel, { once: true });
  });

/** Answers after the set latency, or fails with the set error, like a slow or broken server. */
export const answer = async <Result>(
  store: SampleStore,
  options: CallOptions | undefined,
  work: () => Result,
): Promise<Result> => {
  await wait(store.runtime.latencyMs, options?.signal);
  const { failure } = store.runtime;
  if (failure !== null) throw sampleError(failure, 'The sample API was set to fail.');
  return work();
};

/** The context the public presenters need: areas, the time, and the published tours. */
export const presentContext = (store: SampleStore): PresentContext => ({
  areas: new Map(store.state.areas.map((area) => [area.id, area])),
  now: store.now(),
  tourSceneCounts: new Map(
    [...store.state.publishedTours.values()].map((tour) => [tour.id, tour.scenes.length]),
  ),
});

/** Every staff write is recorded in the activity log. */
export const record = (
  store: SampleStore,
  entry: Pick<ActivityEntry, 'action' | 'entity' | 'entityId' | 'entityLabel' | 'changes'>,
) => {
  const { actor, state } = store;
  state.activity = [
    {
      ...entry,
      id: store.newId('activity'),
      actor: { id: actor.id, name: actor.name },
      at: store.now().toISOString(),
      isSample: true,
    },
    ...state.activity,
  ];
};

/** Saves a new record (no id) or a newer version of one, and returns what was stored. */
export const upsert = <Item extends { readonly id: string; readonly version: number }>(
  items: readonly Item[],
  id: string | null,
  version: number | undefined,
  build: (current: Item | undefined) => Item,
): { items: Item[]; saved: Item } => {
  const current = id === null ? undefined : items.find((item) => item.id === id);
  if (id !== null && !current) throw notFound('The record');
  if (current) checkVersion(current, version ?? 0);
  const saved = build(current);
  return {
    items: current ? items.map((item) => (item.id === id ? saved : item)) : [...items, saved],
    saved,
  };
};
