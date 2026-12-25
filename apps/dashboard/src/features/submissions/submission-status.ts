import type { StaffSubmission, SubmissionStatus, UpdateSubmissionRequest } from '@uplink/contracts';

/**
 * Where a submission can go next: new → contacted → visit planned → became a house, and a
 * rejection (with a reason) from any open step. Converted and rejected are the end.
 */
const NEXT: Readonly<Record<SubmissionStatus, readonly SubmissionStatus[]>> = {
  new: ['contacted', 'rejected'],
  contacted: ['visit_planned', 'rejected'],
  visit_planned: ['converted', 'rejected'],
  converted: [],
  rejected: [],
};

export const nextStatuses = (status: SubmissionStatus) => NEXT[status];

export const STATUS_TONE = {
  new: 'accent',
  contacted: 'neutral',
  visit_planned: 'warning',
  converted: 'success',
  rejected: 'danger',
} as const satisfies Record<SubmissionStatus, string>;

type SubmissionChange = {
  readonly status?: SubmissionStatus;
  readonly assignedTo?: string | null;
  readonly rejectReason?: string;
  readonly listingId?: string;
};

/**
 * The whole update for one change, with the version read. A reason goes only with a rejection, a
 * house only with a conversion, and what is not changed is sent as it was.
 */
export const submissionUpdate = (
  submission: StaffSubmission,
  change: SubmissionChange,
): UpdateSubmissionRequest => {
  const status = change.status ?? submission.status;
  const rejectReason =
    status === 'rejected' ? (change.rejectReason ?? submission.rejectReason) : undefined;
  return {
    version: submission.version,
    status,
    ...(rejectReason !== undefined && { rejectReason }),
    listingId:
      status === 'converted' ? (change.listingId ?? submission.listingId) : submission.listingId,
    assignedTo: change.assignedTo === undefined ? submission.assignedTo : change.assignedTo,
  };
};
