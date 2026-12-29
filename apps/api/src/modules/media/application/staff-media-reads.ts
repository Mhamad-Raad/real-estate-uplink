import type { Clock } from '../../../shared/kernel/clock.ts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import { ensureCan } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import type { Media } from '../domain/media.ts';
import { ensureDocument } from '../domain/media-rules.ts';
import { canSeeDocuments, ensureCanWork, resourceOf } from './media-access.ts';
import type { MediaFiles, MediaListings, MediaRepository } from './ports.ts';

export type MediaReadDependencies = {
  readonly media: MediaRepository;
  readonly listings: MediaListings;
  readonly files: MediaFiles;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
  readonly clock: Clock;
};

/** A private document link works this long. */
export const DOCUMENT_LINK_SECONDS = 5 * 60;

/**
 * Every file of a house in any status, for the dashboard's photos and tour tabs. Documents only
 * for those who may open them.
 */
export const createListMedia =
  ({ media, listings }: MediaReadDependencies) =>
  async (context: StaffContext, listingId: string): Promise<Media[]> => {
    const listing = await listings.find(listingId);
    if (listing === null) throw new NotFoundError('listing');
    ensureCan(context.actor, 'dashboard.view', resourceOf(listing));
    const files = await media.listByListing(listingId);
    return canSeeDocuments(context.actor, listing)
      ? files
      : files.filter((file) => file.kind !== 'document');
  };

export type DocumentLink = { readonly url: string; readonly expiresAt: Date };

/**
 * A five-minute download link to the owner's agreement, for those who edit houses. Every opening
 * is written to the audit log: the file holds the owner's personal data.
 */
export const createOpenDocument =
  ({ media, listings, files, audit, transactions, clock }: MediaReadDependencies) =>
  async (context: StaffContext, mediaId: string): Promise<DocumentLink> => {
    const document = await media.findById(mediaId);
    const listing = document === null ? null : await listings.find(document.listingId);
    if (document === null || listing === null) throw new NotFoundError('media');
    ensureCanWork(context.actor, document.kind, listing);
    ensureDocument(document);
    if (document.documentKey === null) throw new NotFoundError('document file');
    const extension = document.documentKey.endsWith('.pdf') ? 'pdf' : 'jpg';
    const url = await files.signPrivateDownload(
      document.documentKey,
      `agreement.${extension}`,
      DOCUMENT_LINK_SECONDS,
    );
    await transactions.run(() =>
      audit.recordStaffWrite(context, {
        action: 'media.document.open',
        entity: 'media',
        entityId: mediaId,
        before: null,
        after: { listingId: document.listingId, linkSeconds: DOCUMENT_LINK_SECONDS },
      }),
    );
    return { url, expiresAt: new Date(clock.now().getTime() + DOCUMENT_LINK_SECONDS * 1000) };
  };
