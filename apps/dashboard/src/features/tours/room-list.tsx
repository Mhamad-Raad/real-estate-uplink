'use client';

import { DragDropProvider } from '@dnd-kit/react';
import { isSortable, useSortable } from '@dnd-kit/react/sortable';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { formatNumber } from '@uplink/i18n';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useDragAccessibility } from '@/lib/use-drag-accessibility';
import { Badge, Button, cn, focusRing } from '@/ui';

export type RoomRow = {
  readonly id: string;
  readonly name: string;
  /** No door leads there from the start room. */
  readonly isCutOff?: boolean;
};

type RoomListProps = {
  readonly rooms: readonly RoomRow[];
  readonly startId: string;
  readonly selectedId: string;
  readonly canEdit: boolean;
  readonly onSelect: (id: string) => void;
  readonly onMove: (from: number, to: number) => void;
};

type RoomItemProps = Omit<RoomListProps, 'rooms' | 'onMove'> & {
  readonly room: RoomRow;
  readonly index: number;
  readonly count: number;
  readonly onMove: (to: number) => void;
};

const RoomItem = ({
  room,
  index,
  count,
  startId,
  selectedId,
  canEdit,
  onSelect,
  onMove,
}: RoomItemProps) => {
  const { t } = useTranslation();
  const { ref, handleRef, isDragging } = useSortable({ id: room.id, index, disabled: !canEdit });
  const isSelected = room.id === selectedId;
  return (
    <li
      ref={ref}
      className={cn(
        'flex items-center gap-1 rounded-input border border-line bg-surface p-1',
        isSelected && 'border-accent',
        isDragging && 'opacity-70',
      )}
    >
      {canEdit && (
        <button
          ref={handleRef}
          type="button"
          aria-label={t('dashboardTours.rooms.drag', { room: room.name })}
          className={cn(
            'flex size-11 shrink-0 cursor-grab items-center justify-center rounded-chip text-text-3 hover:bg-surface-2',
            focusRing,
          )}
        >
          <GripVertical aria-hidden className="size-5" />
        </button>
      )}
      <button
        type="button"
        aria-current={isSelected || undefined}
        aria-label={t('dashboardTours.rooms.select', { room: room.name })}
        onClick={() => {
          onSelect(room.id);
        }}
        className={cn(
          'flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-1 rounded-chip px-3 py-1 text-start text-body hover:bg-surface-2',
          isSelected && 'text-accent',
          focusRing,
        )}
      >
        <span dir="auto" className="max-w-full truncate" title={room.name}>
          {room.name}
        </span>
        {/* Under the name, which would have no room beside them. */}
        {room.isCutOff === true && <Badge tone="danger">{t('dashboardTours.rooms.noDoor')}</Badge>}
        {room.id === startId && <Badge tone="accent">{t('dashboardTours.rooms.start')}</Badge>}
      </button>
      {canEdit && (
        <>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('dashboardTours.rooms.moveUp', { room: room.name })}
            disabled={index === 0}
            onClick={() => {
              onMove(index - 1);
            }}
          >
            <ArrowUp aria-hidden className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('dashboardTours.rooms.moveDown', { room: room.name })}
            disabled={index === count - 1}
            onClick={() => {
              onMove(index + 1);
            }}
          >
            <ArrowDown aria-hidden className="size-4" />
          </Button>
        </>
      )}
    </li>
  );
};

/** Announcements and instructions for keyboard and screen reader dragging, in our words. */
const useAccessibility = (rooms: readonly RoomRow[]) => {
  const { t } = useTranslation();
  const nameOf = (id: unknown) => rooms.find((room) => room.id === id)?.name ?? '';
  const place = (index: number) => formatNumber(index + 1);
  return useDragAccessibility(t('dashboardTours.rooms.dragHelp'), {
    dragstart: ({ operation: { source } }) =>
      source ? t('dashboardTours.rooms.picked', { room: nameOf(source.id) }) : undefined,
    dragover: ({ operation: { source } }) =>
      isSortable(source)
        ? t('dashboardTours.rooms.over', {
            room: nameOf(source.id),
            position: place(source.index),
          })
        : undefined,
    dragend: ({ operation: { source }, canceled }) => {
      if (!isSortable(source)) return undefined;
      const room = nameOf(source.id);
      return canceled
        ? t('dashboardTours.rooms.cancelled', { room })
        : t('dashboardTours.rooms.dropped', { room, position: place(source.index) });
    },
  });
};

/** The rooms in the order customers walk the room list, sortable by drag or by the arrows. */
export const RoomList = ({ rooms, onMove, ...item }: RoomListProps) => {
  const { t } = useTranslation();
  const headingId = useId();
  const accessibility = useAccessibility(rooms);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div>
        <h2 id={headingId} className="text-title-3">
          {t('dashboardTours.rooms.title')}
        </h2>
        {item.canEdit && (
          <p className="text-caption text-text-3">{t('dashboardTours.rooms.hint')}</p>
        )}
      </div>
      <DragDropProvider
        plugins={(defaults) => [...defaults, ...accessibility]}
        onDragEnd={({ operation: { source }, canceled }) => {
          if (canceled || !isSortable(source)) return;
          if (source.initialIndex !== source.index) onMove(source.initialIndex, source.index);
        }}
      >
        <ol className="flex flex-col gap-2">
          {rooms.map((room, index) => (
            <RoomItem
              key={room.id}
              room={room}
              index={index}
              count={rooms.length}
              {...item}
              onMove={(to) => {
                onMove(index, to);
              }}
            />
          ))}
        </ol>
      </DragDropProvider>
    </section>
  );
};
