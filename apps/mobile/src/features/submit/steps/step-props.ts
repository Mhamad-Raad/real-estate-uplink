import type { SubmissionDraft } from '../draft';
import type { Field } from '../submission-form';

export type StepProps = {
  readonly draft: SubmissionDraft;
  /** The fields to mark, once the owner has tried to move on from this step. */
  readonly problems: ReadonlySet<Field>;
};
