import {
  bigint,
  index,
  integer,
  pgSequence,
  pgTable,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { areas } from './areas.ts';
import { at, id, timestamps, version } from './columns.ts';
import { currency, dealType, propertyType, submissionStatus } from './enums.ts';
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
    sizeM2: integer(),
    notes: text(),
    consentAt: at().notNull(),
    installId: text().notNull(),
    status: submissionStatus().notNull().default('new'),
    rejectReason: text(),
    listingId: uuid().references(() => listings.id, { onDelete: 'set null' }),
    assignedTo: uuid().references(() => staff.id, { onDelete: 'set null' }),
    version: version(),
    ...timestamps(),
  },
  (t) => [index().on(t.status, t.createdAt), index().on(t.assignedTo), index().on(t.installId)],
);
