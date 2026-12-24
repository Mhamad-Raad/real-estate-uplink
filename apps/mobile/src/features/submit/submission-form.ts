import {
  type CreateSubmissionRequest,
  createSubmissionRequestSchema,
  type Locale,
  UNITS_PER_WHOLE,
} from '@uplink/contracts';
import { normalizePhone, removeDirectionMarks, toLatinDigits } from '@uplink/i18n';
import type { SubmissionDraft } from './draft';

/** The four steps of DESIGN §3.12. */
export const STEPS = ['owner', 'house', 'price', 'finish'] as const;
export type Step = (typeof STEPS)[number];

export type Field = keyof CreateSubmissionRequest;

const STEP_FIELDS: Readonly<Record<Step, readonly Field[]>> = {
  owner: ['ownerName', 'ownerPhone'],
  house: ['areaId', 'propertyType', 'deal', 'bedrooms', 'sizeM2'],
  price: ['askingPrice'],
  finish: ['notes', 'consent'],
};

/** Spaces, commas and the Arabic thousands mark people type between digit groups. */
const GROUPING = /[\s,\u060c\u066c']/g;
/** Fifteen digits stay exact as a number, far above the largest amount the contract allows. */
const WHOLE_NUMBER = /^\d{1,15}$/;

/**
 * A whole number as people type it, in any digits, with or without grouping. Null when blank;
 * not a number when it is not a whole number, so the contract refuses it.
 */
export const parseWholeNumber = (text: string): number | null => {
  const digits = toLatinDigits(removeDirectionMarks(text)).replace(GROUPING, '');
  if (digits === '') return null;
  return WHOLE_NUMBER.test(digits) ? Number(digits) : Number.NaN;
};

/** The request as the draft stands, before the contract has checked it. */
export const toCandidate = (draft: SubmissionDraft, locale: Locale) => {
  const price = parseWholeNumber(draft.price);
  // Farms have no bedrooms (PLAN §9), so a number typed before switching type is dropped.
  const bedrooms = draft.propertyType === 'farm' ? null : parseWholeNumber(draft.bedrooms);
  const sizeM2 = parseWholeNumber(draft.sizeM2);
  // Pasted text brings direction marks and Windows line ends, which the contract refuses.
  const notes = removeDirectionMarks(draft.notes).replace(/\r\n?/g, '\n').trim();
  return {
    ownerName: removeDirectionMarks(draft.ownerName),
    ownerPhone: normalizePhone(draft.ownerPhone) ?? draft.ownerPhone,
    ...(draft.areaId !== null && { areaId: draft.areaId }),
    ...(draft.propertyType !== null && { propertyType: draft.propertyType }),
    ...(draft.deal !== null && { deal: draft.deal }),
    askingPrice: {
      amount: price === null ? Number.NaN : price * UNITS_PER_WHOLE[draft.currency],
      currency: draft.currency,
    },
    ...(bedrooms !== null && { bedrooms }),
    ...(sizeM2 !== null && { sizeM2 }),
    ...(notes !== '' && { notes }),
    locale,
    consent: draft.consent,
  };
};

const isField = (key: PropertyKey | undefined): key is Field =>
  typeof key === 'string' && Object.hasOwn(createSubmissionRequestSchema.shape, key);

/** The fields the contract refuses, for the whole form. */
export const problemsOf = (draft: SubmissionDraft, locale: Locale): ReadonlySet<Field> => {
  const result = createSubmissionRequestSchema.safeParse(toCandidate(draft, locale));
  if (result.success) return new Set();
  return new Set(result.error.issues.flatMap(({ path }) => (isField(path[0]) ? [path[0]] : [])));
};

/** The refused fields that belong to one step, so each step is checked before the next. */
export const stepProblems = (
  step: Step,
  draft: SubmissionDraft,
  locale: Locale,
): ReadonlySet<Field> => {
  const problems = problemsOf(draft, locale);
  return new Set(STEP_FIELDS[step].filter((field) => problems.has(field)));
};

/** The first step with a problem, to send the owner back to it. */
export const firstStepWithProblems = (draft: SubmissionDraft, locale: Locale): Step | null =>
  STEPS.find((step) => stepProblems(step, draft, locale).size > 0) ?? null;

/** The request to send, or null while the contract refuses it. */
export const toRequest = (
  draft: SubmissionDraft,
  locale: Locale,
): CreateSubmissionRequest | null => {
  const result = createSubmissionRequestSchema.safeParse(toCandidate(draft, locale));
  return result.success ? result.data : null;
};
