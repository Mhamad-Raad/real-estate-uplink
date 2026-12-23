'use client';

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { isUplinkApiError, useReorderListingPhotos } from '@uplink/api-client';
import type { Photo, StaffListing } from '@uplink/contracts';
import { formatNumber, isolateLtr } from '@uplink/i18n';
import { GripVertical } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, buttonStyles, cn, EmptyState, HousePhoto, toast } from '@/ui';
import { SaveTroubleNote } from '../form/editor-form';
import type { Reload, SaveTrouble } from '../form/use-listing-form';
import { FormSection } from '../form-section';
import { useReduceMotion } from '../use-reduce-motion';

/** About one row on a wide screen is in view when the tab opens. */
const EAGER_PHOTOS = 5;

type PhotoCardProps = {
  readonly photo: Photo;
  readonly place: number;
  readonly code: string;
};

const PhotoCard = ({ photo, place, code }: PhotoCardProps) => {
  const { t } = useTranslation();
  const reduceMotion = useReduceMotion();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: photo.id });
  const number = formatNumber(place);
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        ...(!reduceMotion && transition !== undefined && { transition: transition }),
      }}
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
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={t('dashboardHouses.photos.move', { number })}
          className={cn(buttonStyles({ variant: 'ghost', size: 'icon' }), 'cursor-grab touch-none')}
        >
          <GripVertical aria-hidden className="size-5" />
        </button>
      </div>
    </li>
  );
};

/** Words a screen reader hears while a photo is moved by keyboard or pointer. */
const useAnnouncements = (order: readonly Photo[]) => {
  const { t } = useTranslation();
  const placeOf = (id: string | number | undefined) =>
    formatNumber(order.findIndex((photo) => photo.id === id) + 1);
  return {
    screenReaderInstructions: { draggable: t('dashboardHouses.photos.instructions') },
    announcements: {
      onDragStart: ({ active }) =>
        t('dashboardHouses.photos.pickedUp', { from: placeOf(active.id) }),
      onDragOver: ({ over }) =>
        over ? t('dashboardHouses.photos.movedTo', { to: placeOf(over.id) }) : undefined,
      onDragEnd: ({ over }) =>
        over ? t('dashboardHouses.photos.dropped', { to: placeOf(over.id) }) : undefined,
      onDragCancel: () => t('dashboardHouses.photos.cancelled'),
    },
  } satisfies Parameters<typeof DndContext>[0]['accessibility'];
};

const sameOrder = (a: readonly Photo[], b: readonly Photo[]) =>
  a.length === b.length && a.every((photo, index) => photo.id === b[index]?.id);

export const PhotosTab = ({
  listing,
  onReload,
}: {
  readonly listing: StaffListing;
  readonly onReload: Reload;
}) => {
  const { t } = useTranslation();
  const dndId = useId();
  const [order, setOrder] = useState(listing.photos);
  const [trouble, setTrouble] = useState<SaveTrouble>(null);
  const reorder = useReorderListingPhotos(listing.id);
  const accessibility = useAnnouncements(order);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const isChanged = !sameOrder(order, listing.photos);

  const move = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setOrder((photos) =>
      arrayMove(
        photos,
        photos.findIndex(({ id }) => id === active.id),
        photos.findIndex(({ id }) => id === over.id),
      ),
    );
  };

  const save = () => {
    setTrouble(null);
    reorder.mutate(
      { version: listing.version, photoIds: order.map(({ id }) => id) },
      {
        onSuccess: () => {
          toast.success(t('dashboardHouses.photos.saved'));
        },
        onError: (error) => {
          setTrouble(
            isUplinkApiError(error) && error.code === 'VERSION_CONFLICT' ? 'conflict' : 'failed',
          );
        },
      },
    );
  };

  if (listing.photos.length === 0) {
    return (
      <EmptyState
        title={t('dashboardHouses.photos.emptyTitle')}
        body={t('dashboardHouses.photos.emptyBody')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <FormSection
        title={t('dashboardHouses.photos.heading')}
        hint={`${t('dashboardHouses.photos.hint')} ${listing.isSample ? t('dashboardHouses.photos.samples') : ''}`.trim()}
        isWide
      >
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={move}
          accessibility={accessibility}
        >
          <SortableContext items={order.map(({ id }) => id)} strategy={rectSortingStrategy}>
            <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {order.map((photo, index) => (
                <PhotoCard key={photo.id} photo={photo} place={index + 1} code={listing.code} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      </FormSection>
      <PhotoSaveBar
        trouble={trouble}
        isChanged={isChanged}
        isSaving={reorder.isPending}
        onSave={save}
        onReset={() => {
          setOrder(listing.photos);
        }}
        onReload={() => {
          void onReload().then((fresh) => {
            if (fresh === undefined) return;
            setTrouble(null);
            setOrder(fresh.photos);
          });
        }}
      />
    </div>
  );
};

const PhotoSaveBar = ({
  trouble,
  isChanged,
  isSaving,
  onSave,
  onReset,
  onReload,
}: {
  readonly trouble: SaveTrouble;
  readonly isChanged: boolean;
  readonly isSaving: boolean;
  readonly onSave: () => void;
  readonly onReset: () => void;
  readonly onReload: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <SaveTroubleNote trouble={trouble} onReload={onReload} />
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
