'use client';

import { isolate } from '@uplink/i18n';
import { Check, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusRow } from '@/lib/focus-near';
import { Button } from '@/ui';
import type { ShownRoom } from './room-view';
import type { ImportWork } from './use-import-work';
import { useRoomName, useStateWords } from './use-words';

/** What trying again does for this room; undefined when it needs nothing, or the folder first. */
const tryAgain = ({ room, view }: ShownRoom, work: ImportWork) => {
  if (view.kind === 'stopped') return () => work.sendAgain(room.id);
  if (view.kind !== 'refused') return undefined;
  const { mediaId } = room;
  if (view.failure === 'processing_failed' && mediaId !== null) {
    return () => work.prepareAgain(mediaId);
  }
  return work.hasFolder ? () => work.sendAgain(room.id) : undefined;
};

/** One room of the tour on its way: its name, how far it is, and trying it again. */
export const RoomRow = ({
  shown,
  work,
}: {
  readonly shown: ShownRoom;
  readonly work: ImportWork;
}) => {
  const { t } = useTranslation();
  const roomName = useRoomName();
  const stateWords = useStateWords();
  const [isTrying, setIsTrying] = useState(false);
  const { room, view } = shown;
  const name = roomName(room);
  const retry = tryAgain(shown, work);
  const isBad = view.kind === 'stopped' || view.kind === 'refused';
  return (
    <li className="flex min-h-13 items-center gap-2 rounded-input border border-line bg-surface-2 py-1 ps-4 pe-1">
      <div className="flex min-w-0 grow flex-wrap items-baseline gap-x-3 py-2">
        <span className="truncate text-body text-text" title={name}>
          <bdi>{name}</bdi>
        </span>
        <span className={isBad ? 'text-caption text-danger' : 'text-caption text-text-2'}>
          {stateWords(view)}
        </span>
      </div>
      {view.kind === 'ready' && <Check aria-hidden className="me-3 size-5 shrink-0 text-success" />}
      {retry !== undefined && (
        <Button
          variant="ghost"
          size="icon"
          isLoading={isTrying}
          aria-label={t('dashboardTourImport.retry', { room: isolate(name) })}
          onClick={({ currentTarget }) => {
            focusRow(currentTarget);
            setIsTrying(true);
            void Promise.resolve(retry()).finally(() => {
              setIsTrying(false);
            });
          }}
        >
          <RotateCw aria-hidden className="size-5" />
        </Button>
      )}
    </li>
  );
};
