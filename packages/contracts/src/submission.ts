import { z } from 'zod';
import { FACT_LIMITS } from './listing/facts.ts';
import { photoSchema } from './listing/photo.ts';
import {
  dealSchema,
  propertyTypeSchema,
  type SubmissionStatus,
  submissionStatusSchema,
  currencySchema,
} from './shared/enums.ts';
import { idSchema, instantSchema, submissionReferenceSchema, versionSchema } from './shared/ids.ts';
import { positiveAmountSchema } from './shared/money.ts';
import { phoneSchema } from './shared/phone.ts';
import { lineSchema, localeSchema, paragraphSchema } from './shared/text.ts';

export const SUBMISSION_LIMITS = { photos: 10, notes: 1000, name: 100, rejectReason: 500 } as const;

/** What an owner tells us about their house in the app (DESIGN §3.12). */
const submissionShape = {
  ownerName: lineSchema(SUBMISSION_LIMITS.name),
  ownerPhone: phoneSchema,
  areaId: idSchema,
  propertyType: propertyTypeSchema,
  deal: dealSchema,
  askingPrice: z.strictObject({ amount: positiveAmountSchema, currency: currencySchema }),
  bedrooms: z.int().min(0).max(FACT_LIMITS.rooms).optional(),
  sizeM2: z.int().min(10).max(FACT_LIMITS.sizeM2).optional(),
  notes: paragraphSchema(SUBMISSION_LIMITS.notes).optional(),
  /** The language the owner used, so staff reply in it. */
  locale: localeSchema,
};

/** The details of a submission without the consent; parsing drops any other field. */
export const submissionDetailsSchema = z.object(submissionShape);

/** The owner must agree to be contacted and to the terms before sending. */
export const createSubmissionRequestSchema = z.strictObject({
  ...submissionShape,
  consent: z.literal(true),
});

/**
 * The place rules the API names in `details.rule` when it refuses a submission with
 * `VALIDATION_FAILED`. The app then asks the owner to pick the area again.
 */
export const submissionPlaceRuleCodes = [
  'area_missing',
  'area_archived',
  'area_not_in_city',
  'city_not_offered',
] as const;
export type SubmissionPlaceRuleCode = (typeof submissionPlaceRuleCodes)[number];

export const createSubmissionResponseSchema = z.strictObject({
  reference: submissionReferenceSchema,
});

/**
 * Where a submission can go next: new → contacted → visit planned → became a house, and a
 * rejection (with a reason) from any open step. Converted and rejected are the end. The sample API
 * enforces it and the dashboard offers only these steps.
 */
const NEXT: Readonly<Record<SubmissionStatus, readonly SubmissionStatus[]>> = {
  new: ['contacted', 'rejected'],
  contacted: ['visit_planned', 'rejected'],
  visit_planned: ['converted', 'rejected'],
  converted: [],
  rejected: [],
};

export const nextSubmissionStatuses = (status: SubmissionStatus) => NEXT[status];

type SubmissionRulesInput = {
  readonly status: z.infer<typeof submissionStatusSchema>;
  readonly rejectReason?: string | undefined;
  readonly listingId?: string | null | undefined;
};

/** A rejection says why; a conversion points at the draft house it became. */
const submissionRules = (submission: SubmissionRulesInput, context: z.RefinementCtx) => {
  const issue = (path: string, message: string) => {
    context.addIssue({ code: 'custom', path: [path], message, input: submission });
  };
  if ((submission.status === 'rejected') !== (submission.rejectReason !== undefined)) {
    issue('rejectReason', 'A rejected submission, and only one, has a reason.');
  }
  if (submission.status === 'converted' && submission.listingId === null) {
    issue('listingId', 'A converted submission points at its house.');
  }
};

/** A submission with the owner's contact details. Staff only. */
export const staffSubmissionSchema = z
  .strictObject({
    ...submissionShape,
    id: idSchema,
    reference: submissionReferenceSchema,
    consentAt: instantSchema,
    status: submissionStatusSchema,
    rejectReason: lineSchema(SUBMISSION_LIMITS.rejectReason).optional(),
    listingId: idSchema.nullable(),
    assignedTo: idSchema.nullable(),
    photos: z.array(photoSchema).max(SUBMISSION_LIMITS.photos),
    version: versionSchema,
    createdAt: instantSchema,
    updatedAt: instantSchema,
    isSample: z.boolean(),
  })
  .superRefine(submissionRules);

export const updateSubmissionRequestSchema = z
  .strictObject({
    version: versionSchema,
    status: submissionStatusSchema,
    rejectReason: lineSchema(SUBMISSION_LIMITS.rejectReason).optional(),
    /** The draft house made from it, set when it is converted. */
    listingId: idSchema.nullable(),
    assignedTo: idSchema.nullable(),
  })
  .superRefine(submissionRules);

export type CreateSubmissionRequest = z.infer<typeof createSubmissionRequestSchema>;
export type CreateSubmissionResponse = z.infer<typeof createSubmissionResponseSchema>;
export type StaffSubmission = z.infer<typeof staffSubmissionSchema>;
export type UpdateSubmissionRequest = z.infer<typeof updateSubmissionRequestSchema>;
