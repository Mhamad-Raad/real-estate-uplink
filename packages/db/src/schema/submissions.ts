import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgSequence,
  pgTable,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { areas } from './areas.ts';
import { at, E164, id, timestamps, version } from './columns.ts';
import { currency, dealType, locale, propertyType, submissionStatus } from './enums.ts';
import { listings } from './listings.ts';
import { staff } from './staff.ts';

/** Numbers for submission references (`SUB-0001`); the domain formats them. */
export const submissionReferenceSequence = pgSequence('submission_reference_seq', {
  startWith: 1,
});

/** Houses offered by their owners from the app. Owner name and phone are private. */
export const submissions = pgTable(
  'submissions',
  {
    id: id(),
    reference: text().notNull().unique(),
    ownerName: text().notNull(),
    ownerPhone: text().notNull(),
    areaId: uuid().references(() => areas.id, { onDelete: 'restrict' }),
    propertyType: propertyType().notNull(),
    deal: dealType().notNull(),
    askingPrice: bigint({ mode: 'number' }),
    currency: currency(),
    bedrooms: smallint(),
    sizeM2: integer('size_m2'),
    notes: text(),
    locale: locale().notNull(),
    consentAt: at().notNull(),
    installId: text().notNull(),
    status: submissionStatus().notNull().default('new'),
    rejectReason: text(),
    listingId: uuid().references(() => listings.id, { onDelete: 'set null' }),
    assignedTo: uuid().references(() => staff.id, { onDelete: 'set null' }),
    isSample: boolean().notNull().default(false),
    version: version(),
    ...timestamps(),
  },
  (t) => [
    check('submissions_owner_phone_e164', sql`${t.ownerPhone} ~ ${sql.raw(`'${E164}'`)}`),
    check('submissions_asking_price_positive', sql`${t.askingPrice} > 0`),
    index().on(t.status, t.createdAt),
    index().on(t.assignedTo),
    index().on(t.installId),
    index().on(t.listingId),
    index().on(t.areaId),
  ],
);
