import { staffSessions, staffSignInLocks, staffVerifications, type Database } from '@uplink/db';
import { lt, or } from 'drizzle-orm';
import { SESSION_MAX_SECONDS } from '../domain/session-policy.ts';

/** Removes sessions past their idle or 30-day end, ended links and old pauses. Run by the worker. */
export const pruneStaffAuth = async (db: Database, now: Date) => {
  const oldestSignIn = new Date(now.getTime() - SESSION_MAX_SECONDS * 1000);
  await db
    .delete(staffSessions)
    .where(or(lt(staffSessions.expiresAt, now), lt(staffSessions.createdAt, oldestSignIn)));
  await db.delete(staffVerifications).where(lt(staffVerifications.expiresAt, now));
  await db.delete(staffSignInLocks).where(lt(staffSignInLocks.expiresAt, now));
};
