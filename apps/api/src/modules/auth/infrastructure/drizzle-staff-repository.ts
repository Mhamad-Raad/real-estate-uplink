import { staff, staffSessions, staffVerifications } from '@uplink/db';
import { and, count, eq, ne, sql } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { StaffRepository } from '../application/ports.ts';
import type { StaffAccount } from '../domain/staff-account.ts';

const columns = {
  id: staff.id,
  name: staff.name,
  email: staff.email,
  role: staff.role,
  locale: staff.locale,
  banned: staff.banned,
  twoFactorEnabled: staff.twoFactorEnabled,
  deviceEpoch: staff.deviceEpoch,
  version: staff.version,
  createdAt: staff.createdAt,
  isSample: staff.isSample,
};

type Row = { [K in keyof typeof columns]: (typeof columns)[K]['_']['data'] };

const toAccount = ({ banned, ...row }: Row): StaffAccount => ({ ...row, isActive: !banned });

const UNIQUE_VIOLATION = '23505';

const isUniqueViolation = (error: unknown) =>
  error instanceof Error &&
  'cause' in error &&
  typeof error.cause === 'object' &&
  error.cause !== null &&
  'code' in error.cause &&
  error.cause.code === UNIQUE_VIOLATION;

// Any number: it only has to be the same for every run that changes owners.
const OWNERS_LOCK = 7_310_001;

type Reads = Pick<
  StaffRepository,
  'findById' | 'findByEmail' | 'countActiveOwners' | 'countOwners' | 'listActiveOwners'
>;

// Sample rows (seed data) are not people: they never keep the team from losing its last owner.
const realOwner = and(eq(staff.role, 'owner'), eq(staff.isSample, false));
const activeOwner = and(realOwner, eq(staff.banned, false));

const reads = (executor: () => Executor): Reads => ({
  findById: async (id) => {
    const [row] = await executor().select(columns).from(staff).where(eq(staff.id, id));
    return row === undefined ? null : toAccount(row);
  },
  findByEmail: async (email) => {
    const [row] = await executor().select(columns).from(staff).where(eq(staff.email, email));
    return row === undefined ? null : toAccount(row);
  },
  countActiveOwners: async () => {
    const [row] = await executor().select({ total: count() }).from(staff).where(activeOwner);
    return row?.total ?? 0;
  },
  countOwners: async () => {
    const [row] = await executor().select({ total: count() }).from(staff).where(realOwner);
    return row?.total ?? 0;
  },
  listActiveOwners: async () => {
    const rows = await executor().select(columns).from(staff).where(activeOwner);
    return rows.map(toAccount);
  },
});

/** Writes on the open transaction (see `createDrizzleTransactions`). */
export const createDrizzleStaffRepository = (executor: () => Executor): StaffRepository => ({
  ...reads(executor),
  create: async (input) => {
    try {
      const [row] = await executor().insert(staff).values(input).returning(columns);
      if (row === undefined) throw new Error('Staff insert returned no row');
      return toAccount(row);
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  },
  update: async (id, version, change) => {
    const [row] = await executor()
      .update(staff)
      .set({
        role: change.role,
        banned: !change.isActive,
        banReason: null,
        version: sql`${staff.version} + 1`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(staff.id, id), eq(staff.version, version)))
      .returning(columns);
    return row === undefined ? null : toAccount(row);
  },
  // A transaction lock: with no owner row yet, there is no row to lock.
  lockOwners: async () => {
    await executor().execute(sql`select pg_advisory_xact_lock(${OWNERS_LOCK})`);
  },
  endSessions: async (staffId) => {
    await executor().delete(staffSessions).where(eq(staffSessions.staffId, staffId));
  },
  endSession: async (sessionId) => {
    await executor().delete(staffSessions).where(eq(staffSessions.id, sessionId));
  },
  endOtherSessions: async (staffId, keepSessionId) => {
    await executor()
      .delete(staffSessions)
      .where(and(eq(staffSessions.staffId, staffId), ne(staffSessions.id, keepSessionId)));
  },
  // Every link and waiting sign-in row the library keeps for a member holds their id as value.
  endLinks: async (staffId) => {
    await executor().delete(staffVerifications).where(eq(staffVerifications.value, staffId));
  },
  forgetDevices: async (staffId) => {
    await executor()
      .update(staff)
      .set({ deviceEpoch: sql`${staff.deviceEpoch} + 1` })
      .where(eq(staff.id, staffId));
  },
});
