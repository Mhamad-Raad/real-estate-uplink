import { RESET_EMAIL_GAP_SECONDS, RESET_EMAIL_PER_STAFF_DAY } from '../domain/sign-in-limits.ts';
import type { AttemptStore, OneUseMarks, StaffRepository } from './ports.ts';

const resetEmailMark = (staffId: string) => `resetEmail:${staffId}`;

type LinkDependencies = { readonly staff: StaffRepository; readonly marks: OneUseMarks };

/** Ends every link of the member; a reset link asked for right after is then sent at once. */
export const endMemberLinks = async (deps: LinkDependencies, staffId: string) => {
  await deps.staff.endLinks(staffId);
  await deps.marks.release(resetEmailMark(staffId));
};

/**
 * May a reset email go out. When it may, `keep` settles the count once the email is sent, and
 * `giveBack` undoes it if the send fails.
 */
export type ResetEmailSlot =
  | {
      readonly kind: 'send';
      readonly keep: () => Promise<void>;
      readonly giveBack: () => Promise<void>;
    }
  | { readonly kind: 'recentLink' }
  | { readonly kind: 'dailyCap' };

/**
 * Not while a link sent in the last 15 minutes still works, and at most five a day. Anyone can
 * ask for one, so this keeps a member's inbox quiet.
 */
export const takeResetEmailSlot = async (
  deps: LinkDependencies & { readonly attempts: AttemptStore },
  staffId: string,
): Promise<ResetEmailSlot> => {
  const mark = resetEmailMark(staffId);
  if (!(await deps.marks.take(mark, RESET_EMAIL_GAP_SECONDS))) return { kind: 'recentLink' };
  const hit = await deps.attempts.hit(RESET_EMAIL_PER_STAFF_DAY, staffId);
  if (hit.hits > RESET_EMAIL_PER_STAFF_DAY.limit) return { kind: 'dailyCap' };
  return {
    kind: 'send',
    keep: () => Promise.resolve(),
    giveBack: async () => {
      await deps.marks.release(mark);
      await deps.attempts.refund(RESET_EMAIL_PER_STAFF_DAY, staffId, hit.windowStart);
    },
  };
};
