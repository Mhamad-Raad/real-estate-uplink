'use client';

import { useSortable } from '@dnd-kit/react/sortable';
import { useRemoveMedia } from '@uplink/api-client';
import { mediaRuleCodes, MIN_PHOTOS_TO_PUBLISH, type Photo } from '@uplink/contracts';
import { formatNumber, isolateLtr } from '@uplink/i18n';
import { Ellipsis, GripVertical } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { refusedRuleOf } from '@/lib/write-error';
import { Badge, Button, buttonStyles, cn, Dialog, HousePhoto, Menu, MenuItem, toast } from '@/ui';
import { useReduceMotion } from '../use-reduce-motion';

/** About one row on a wide screen is in view when the tab opens. */
const EAGER_PHOTOS = 5;

type PhotoCardProps = {
  readonly photo: Photo;
  readonly index: number;
  readonly code: string;
  readonly listingId: string;
  /** Off for a role that may only look. */
  readonly canMove: boolean;
  readonly onMakeCover: () => void;
};

const RemovePhoto = ({
  photo,
  listingId,
  number,
  onClose,
}: Pick<PhotoCardProps, 'photo' | 'listingId'> & {
  readonly number: string;
  readonly onClose: () => void;
}) => {
  const { t } = useTranslation();
  const remove = useRemoveMedia(listingId);
  const isBelowMinimum = refusedRuleOf(remove.error, mediaRuleCodes) === 'photos_below_minimum';
  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen && !remove.isPending) onClose();
      }}
      title={t('dashboardUploads.card.removeTitle', { number })}
      description={t('dashboardUploads.card.removeBody')}
    >
      {remove.isError && (
        <p role="alert" className="text-body text-danger">
          {isBelowMinimum
            ? t('dashboardUploads.removeProblems.photos_below_minimum', {
                photos: formatNumber(MIN_PHOTOS_TO_PUBLISH),
              })
            : t('dashboardUploads.removeProblems.failed')}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" disabled={remove.isPending} onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button
          variant="danger"
          isLoading={remove.isPending}
          onClick={() => {
            remove.mutate(photo.id, {
              onSuccess: () => {
                toast.success(t('dashboardUploads.card.removed'));
                onClose();
              },
            });
          }}
        >
          {t('dashboardUploads.card.remove')}
        </Button>
      </div>
    </Dialog>
  );
};

const PhotoMenu = ({
  photo,
  index,
  listingId,
  onMakeCover,
}: Pick<PhotoCardProps, 'photo' | 'index' | 'listingId' | 'onMakeCover'>) => {
  const { t } = useTranslation();
  const [isRemoving, setIsRemoving] = useState(false);
  const number = formatNumber(index + 1);
  return (
    <>
      <Menu
        trigger={
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('dashboardUploads.card.actions', { number })}
          >
            <Ellipsis aria-hidden className="size-5" />
          </Button>
        }
      >
        <MenuItem disabled={index === 0} onSelect={onMakeCover}>
          {t('dashboardUploads.card.makeCover')}
        </MenuItem>
        <MenuItem
          onSelect={() => {
            setIsRemoving(true);
          }}
        >
          {t('dashboardUploads.card.remove')}
        </MenuItem>
      </Menu>
      {isRemoving && (
        <RemovePhoto
          photo={photo}
          listingId={listingId}
          number={number}
          onClose={() => {
            setIsRemoving(false);
          }}
        />
      )}
    </>
  );
};

export const PhotoCard = (props: PhotoCardProps) => {
  const { photo, index, code, canMove } = props;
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
      {place === 1 && (
        <Badge tone="accent" className="absolute start-2 top-2 bg-surface">
          {t('dashboardHouses.photos.cover')}
        </Badge>
      )}
      <div className="flex min-h-15 items-center gap-1 p-2">
        <span className="grow text-caption text-text-3">{number}</span>
        {canMove && (
          <>
            <PhotoMenu {...props} />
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
          </>
        )}
      </div>
    </li>
  );
};
