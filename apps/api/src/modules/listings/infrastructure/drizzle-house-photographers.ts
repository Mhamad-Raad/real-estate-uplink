import { staff } from '@uplink/db';
import { and, asc, eq } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { HousePhotographers } from '../application/ports.ts';
import type { HousePhotographer } from '../domain/listing-photographer.ts';

/** Never the email or anything else of the staff row. */
const columns = { id: staff.id, name: staff.name, role: staff.role, banned: staff.banned };
type Row = Pick<typeof staff.$inferSelect, keyof typeof columns>;

const photographerOf = ({ id, name, role, banned }: Row): HousePhotographer => ({
  id,
  name,
  role,
  isActive: !banned,
});

export const createDrizzleHousePhotographers = (executor: () => Executor): HousePhotographers => ({
  lockForHouse: async (id) => {
    const [row] = await executor().select(columns).from(staff).where(eq(staff.id, id)).for('share');
    return row === undefined ? null : photographerOf(row);
  },
  find: async (id) => {
    const [row] = await executor().select(columns).from(staff).where(eq(staff.id, id));
    return row === undefined ? null : photographerOf(row);
  },
  listAvailable: async () => {
    const rows = await executor()
      .select(columns)
      .from(staff)
      .where(and(eq(staff.role, 'photographer'), eq(staff.banned, false)))
      .orderBy(asc(staff.name), asc(staff.id));
    return rows.map(photographerOf);
  },
});
