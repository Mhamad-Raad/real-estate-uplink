'use client';

import { useReadDocument } from '@uplink/api-client';
import {
  DOCUMENTS_PER_LISTING,
  type MediaContentType,
  MEDIA_MAX_BYTES,
  PHOTO_LIMITS,
  type StaffListing,
  type StaffMedia,
} from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { saveFile } from '@/lib/save-file';
import { useCan } from '@/lib/staff-role';
import { Button, ErrorState, Skeleton, toast } from '@/ui';
import { FormSection } from '../form-section';
import { FilesOnTheirWay } from './files-on-their-way';
import { PickFiles } from './pick-files';
import { useHouseFiles } from './use-house-files';
import { useUploads } from './use-uploads';
import { megabytes } from './use-words';

type SectionProps = {
  readonly listing: StaffListing;
  readonly files: readonly StaffMedia[];
};

const AddPhotos = ({ listing, files }: SectionProps) => {
  const { t } = useTranslation();
  const uploads = useUploads({
    listingId: listing.id,
    kind: 'photo',
    files,
    limit: PHOTO_LIMITS.perListing,
  });
  const isArchived = listing.status === 'archived';
  return (
    <FormSection
      title={t('dashboardUploads.photos.heading')}
      hint={
        isArchived
          ? t('dashboardUploads.archived')
          : t('dashboardUploads.photos.hint', {
              megabytes: megabytes(MEDIA_MAX_BYTES.photo),
              files: formatNumber(PHOTO_LIMITS.perListing),
            })
      }
      isWide
    >
      <PickFiles
        kind="photo"
        label={t('dashboardUploads.photos.pick')}
        uploads={uploads}
        isDisabled={isArchived}
      />
      <FilesOnTheirWay kind="photo" files={files} uploads={uploads} />
    </FormSection>
  );
};

const extensionOf = (type: string) => {
  const extensions: Partial<Record<string, string>> = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
  } satisfies Partial<Record<MediaContentType, string>>;
  return extensions[type] ?? 'pdf';
};

/** Agreements older than the one in use. They count towards the limit, so they can be removed. */
const replacedBy = (currentId: string | null, files: readonly StaffMedia[]) => {
  const current = files.find(({ id }) => id === currentId);
  if (current === undefined) return [];
  return files.filter(
    ({ id, kind, status, createdAt }) =>
      kind === 'document' &&
      status === 'ready' &&
      id !== currentId &&
      Date.parse(createdAt) <= Date.parse(current.createdAt),
  );
};

const OwnerAgreement = ({ listing, files }: SectionProps) => {
  const { t } = useTranslation();
  const uploads = useUploads({
    listingId: listing.id,
    kind: 'document',
    files,
    limit: DOCUMENTS_PER_LISTING,
  });
  const download = useReadDocument((file) => {
    saveFile(file, `agreement-${listing.code}.${extensionOf(file.type)}`);
  });
  const { ownerAgreementMediaId } = listing;
  const hasAgreement = ownerAgreementMediaId !== null;
  const isArchived = listing.status === 'archived';
  return (
    <FormSection
      title={t('dashboardUploads.agreement.heading')}
      hint={
        isArchived
          ? t('dashboardUploads.archived')
          : t('dashboardUploads.agreement.hint', { megabytes: megabytes(MEDIA_MAX_BYTES.document) })
      }
      isWide
    >
      <p className="text-body text-text-2">
        {t(`dashboardUploads.agreement.${hasAgreement ? 'ready' : 'none'}`)}
      </p>
      {hasAgreement && (
        <div>
          <Button
            variant="secondary"
            isLoading={download.isPending}
            onClick={() => {
              download.mutate(ownerAgreementMediaId, {
                onError: () => toast.error(t('dashboardUploads.agreement.openFailed')),
              });
            }}
          >
            <Download aria-hidden className="size-5" />
            {t('dashboardUploads.agreement.open')}
          </Button>
        </div>
      )}
      <PickFiles
        kind="document"
        label={t(`dashboardUploads.agreement.${hasAgreement ? 'replace' : 'pick'}`)}
        uploads={uploads}
        isDisabled={isArchived || uploads.isSending}
      />
      <FilesOnTheirWay
        kind="document"
        files={files}
        uploads={uploads}
        replaced={replacedBy(ownerAgreementMediaId, files)}
      />
    </FormSection>
  );
};

/**
 * Until the files are there. An error of this visit stays while they are asked for again, or the
 * keyboard would lose its place; one of an earlier visit does not count. The button shows only a
 * try the person asked for, not the ones the page makes by itself.
 */
const FilesMissing = ({ media }: { readonly media: ReturnType<typeof useHouseFiles> }) => {
  const [failuresBefore] = useState(media.errorUpdateCount);
  const [isRetrying, setIsRetrying] = useState(false);
  if (!media.isError && media.errorUpdateCount === failuresBefore) {
    return <Skeleton className="h-48 w-full rounded-card" />;
  }
  return (
    <ErrorState
      isRetrying={isRetrying}
      onRetry={() => {
        setIsRetrying(true);
        void media.refetch().finally(() => {
          setIsRetrying(false);
        });
      }}
    />
  );
};

/** Sending photos, and the owner's agreement for those who may see it. */
export const UploadSections = ({ listing }: { readonly listing: StaffListing }) => {
  const media = useHouseFiles(listing);
  const canEdit = useCan('editHouses');
  if (media.data === undefined) return <FilesMissing media={media} />;
  return (
    <>
      <AddPhotos listing={listing} files={media.data} />
      {canEdit && <OwnerAgreement listing={listing} files={media.data} />}
    </>
  );
};
