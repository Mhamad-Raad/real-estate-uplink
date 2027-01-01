'use client';

import { DragDropProvider } from '@dnd-kit/react';
import { isSortable } from '@dnd-kit/react/sortable';
import type { StaffListing } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useDragAccessibility } from '@/lib/use-drag-accessibility';
import { Button, EmptyState } from '@/ui';
import { SaveTroubleNote } from '../form/editor-form';
import type { RefusalReason, SaveTrouble } from '../form/refusal';
import type { Reload } from '../form/use-listing-form';
import { FormSection } from '../form-section';
import { UploadSections } from '../uploads/upload-sections';
import { PhotoCard } from './photo-card';
import { usePhotoOrder } from './use-photo-order';

/** Words a screen reader hears while a photo is moved by keyboard or pointer. */
const useAnnouncements = () => {
  const { t } = useTranslation();
  const place = (index: number) => formatNumber(index + 1);
  return useDragAccessibility(t('dashboardHouses.photos.instructions'), {
    dragstart: ({ operation: { source } }) =>
      isSortable(source)
        ? t('dashboardHouses.photos.pickedUp', { from: place(source.initialIndex) })
        : undefined,
    dragover: ({ operation: { source } }) =>
      isSortable(source)
        ? t('dashboardHouses.photos.movedTo', { to: place(source.index) })
        : undefined,
    dragend: ({ operation: { source }, canceled }) => {
      if (canceled) return t('dashboardHouses.photos.cancelled');
      return isSortable(source)
        ? t('dashboardHouses.photos.dropped', { to: place(source.index) })
        : undefined;
    },
  });
};

type PhotosTabProps = {
  readonly listing: StaffListing;
  readonly onReload: Reload;
};

/** Sending files, and below it the photos the house has. */
export const PhotosTab = (props: PhotosTabProps) => {
  const canSend = useCan('sendPhotos');
  return (
    <div className="flex flex-col gap-6">
      {canSend && <UploadSections key={props.listing.id} listing={props.listing} />}
      <HousePhotos {...props} />
    </div>
  );
};

const HousePhotos = ({ listing, onReload }: PhotosTabProps) => {
  const { t } = useTranslation();
  const photos = usePhotoOrder(listing, onReload);
  const { order } = photos;
  const canMove = useCan('sendPhotos');
  const accessibility = useAnnouncements();

  if (listing.photos.length === 0) {
    return (
      <EmptyState
        title={t('dashboardHouses.photos.emptyTitle')}
        body={t('dashboardHouses.photos.emptyBody')}
      />
    );
  }

  return (
    <div data-reload-scope className="flex flex-col gap-6">
      <FormSection
        title={t('dashboardHouses.photos.heading')}
        hint={`${t(canMove ? 'dashboardHouses.photos.hint' : 'dashboardHouses.readOnly')} ${listing.isSample ? t('dashboardHouses.photos.samples') : ''}`.trim()}
        isWide
      >
        <DragDropProvider
          plugins={(defaults) => [...defaults, ...accessibility]}
          onDragEnd={({ operation: { source }, canceled }) => {
            if (canceled || !isSortable(source)) return;
            if (source.initialIndex !== source.index)
              photos.move(source.initialIndex, source.index);
          }}
        >
          <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {order.map((photo, index) => (
              <PhotoCard
                key={photo.id}
                photo={photo}
                index={index}
                code={listing.code}
                canMove={canMove}
                listingId={listing.id}
                onMakeCover={() => {
                  photos.move(index, 0);
                }}
              />
            ))}
          </ol>
        </DragDropProvider>
      </FormSection>
      {canMove && (
        <PhotoSaveBar
          trouble={photos.trouble}
          reasons={photos.reasons}
          isChanged={photos.isChanged}
          isSaving={photos.isSaving}
          onSave={photos.save}
          onReset={photos.undo}
          onReload={photos.reload}
        />
      )}
    </div>
  );
};

const PhotoSaveBar = ({
  trouble,
  reasons,
  isChanged,
  isSaving,
  onSave,
  onReset,
  onReload,
}: {
  readonly trouble: SaveTrouble;
  readonly reasons: readonly RefusalReason[];
  readonly isChanged: boolean;
  readonly isSaving: boolean;
  readonly onSave: () => void;
  readonly onReset: () => void;
  readonly onReload: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <SaveTroubleNote trouble={trouble} reasons={reasons} onReload={onReload} />
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Button onClick={onSave} isLoading={isSaving} disabled={!isChanged}>
          {t('dashboardHouses.photos.saveOrder')}
        </Button>
        {isChanged && (
          <Button variant="ghost" onClick={onReset} disabled={isSaving}>
            {t('dashboardHouses.save.reset')}
          </Button>
        )}
      </div>
    </div>
  );
};
