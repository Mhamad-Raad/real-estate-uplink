import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { E164, id, timestamps, version } from './columns.ts';
import { leadChannel, leadStatus, locale, preferredTime } from './enums.ts';
import { listings } from './listings.ts';
import { staff } from './staff.ts';

/** Customers who called, wrote or asked for a call back. Name and phone are private. */
export const leads = pgTable(
  'leads',
  {
    id: id(),
    listingId: uuid().references(() => listings.id, { onDelete: 'set null' }),
    channel: leadChannel().notNull(),
    name: text(),
    phone: text(),
    preferredTime: preferredTime(),
    installId: text(),
    locale: locale(),
    status: leadStatus().notNull().default('new'),
    assignedTo: uuid().references(() => staff.id, { onDelete: 'set null' }),
    notes: text(),
    isSample: boolean().notNull().default(false),
    version: version(),
    ...timestamps(),
  },
  (t) => [
    check('leads_phone_e164', sql`${t.phone} ~ ${sql.raw(`'${E164}'`)}`),
    index().on(t.status, t.createdAt),
    index().on(t.listingId),
    index().on(t.assignedTo),
  ],
);
