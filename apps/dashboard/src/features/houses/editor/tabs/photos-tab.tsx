'use client';

import { DragDropProvider } from '@dnd-kit/react';
import { isSortable, useSortable } from '@dnd-kit/react/sortable';
import type { Photo, StaffListing } from '@uplink/contracts';
import { formatNumber, isolateLtr } from '@uplink/i18n';
import { GripVertical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useDragAccessibility } from '@/lib/use-drag-accessibility';
import { Badge, Button, buttonStyles, cn, EmptyState, HousePhoto } from '@/ui';
import { SaveTroubleNote } from '../form/editor-form';
import type { RefusalReason, SaveTrouble } from '../form/refusal';
import type { Reload } from '../form/use-listing-form';
import { FormSection } from '../form-section';
import { usePhotoOrder } from './use-photo-order';
import { useReduceMotion } from '../use-reduce-motion';

/** About one row on a wide screen is in view when the tab opens. */
const EAGER_PHOTOS = 5;

type PhotoCardProps = {
  readonly photo: Photo;
  readonly index: number;
  readonly code: string;
  /** Off for a role that may only look. */
  readonly canMove: boolean;
};

const PhotoCard = ({ photo, index, code, canMove }: PhotoCardProps) => {
  const { t } = useTranslation();
  const reduceMotion = useReduceMotion();
  const { ref, handleRef, isDragging } = useSortable({
    id: photo.id,
    index,
    disabled: !canMove,
    ...(reduceMotion && { transition: null }),
  });
  const place = index + 1;
  const number = formatNumber(place);
  return (
    <li
      ref={ref}
      className={cn(
        'relative flex flex-col overflow-hidden rounded-card border border-line bg-surface',
        isDragging && 'z-10 border-accent',
      )}
    >
      <HousePhoto
        photo={photo}
        alt={t('dashboardHouses.photos.photoAlt', { number, code: isolateLtr(code) })}
        sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
        className="aspect-4/5 w-full"
        isEager={place <= EAGER_PHOTOS}
      />
      <div className="flex items-center justify-between gap-2 p-2">
        <span className="text-caption text-text-3">{number}</span>
        {place === 1 && <Badge tone="accent">{t('dashboardHouses.photos.cover')}</Badge>}
        {canMove && (
          <button
            type="button"
            ref={handleRef}
            aria-label={t('dashboardHouses.photos.move', { number })}
            className={cn(
              buttonStyles({ variant: 'ghost', size: 'icon' }),
              'cursor-grab touch-none',
            )}
          >
            <GripVertical aria-hidden className="size-5" />
          </button>
        )}
      </div>
    </li>
  );
};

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

export const PhotosTab = ({
  listing,
  onReload,
}: {
  readonly listing: StaffListing;
  readonly onReload: Reload;
}) => {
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
