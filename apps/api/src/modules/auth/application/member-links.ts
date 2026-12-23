import { RateLimitedError } from '../../../shared/kernel/errors.ts';
import type { RateLimiter } from '../../../shared/kernel/rate-limit.ts';
import { RESET_EMAIL_GAP_SECONDS, RESET_EMAIL_PER_STAFF_DAY } from '../domain/sign-in-limits.ts';
import type { OneUseMarks, StaffRepository } from './ports.ts';

const resetEmailMark = (staffId: string) => `resetEmail:${staffId}`;

type LinkDependencies = { readonly staff: StaffRepository; readonly marks: OneUseMarks };

/** Ends every link of the member; a reset link asked for right after is then sent at once. */
export const endMemberLinks = async (deps: LinkDependencies, staffId: string) => {
  await deps.staff.endLinks(staffId);
  await deps.marks.release(resetEmailMark(staffId));
};

export type ResetEmailVerdict = 'send' | 'recentLink' | 'dailyCap';

/**
 * Whether a reset email may go out: not while a link sent in the last 15 minutes still works,
 * and at most five a day. Anyone can ask for one, so this keeps a member's inbox quiet.
 */
export const resetEmailVerdict = async (
  deps: LinkDependencies & { readonly limiter: RateLimiter },
  staffId: string,
): Promise<ResetEmailVerdict> => {
  if (!(await deps.marks.take(resetEmailMark(staffId), RESET_EMAIL_GAP_SECONDS))) {
    return 'recentLink';
  }
  try {
    await deps.limiter(RESET_EMAIL_PER_STAFF_DAY, staffId);
    return 'send';
  } catch (error) {
    if (error instanceof RateLimitedError) return 'dailyCap';
    throw error;
  }
};
