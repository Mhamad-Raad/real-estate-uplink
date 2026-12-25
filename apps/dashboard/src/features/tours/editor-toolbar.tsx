'use client';

import { DoorOpen, Info, Crosshair, LocateFixed, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Select } from '@/ui';
import type { RoomRow } from './room-list';

/** What a click on the panorama does: nothing, place a door, or place an info point. */
export type PlaceMode = 'none' | 'door' | 'info';

type EditorToolbarProps = {
  readonly mode: PlaceMode;
  readonly otherRooms: readonly RoomRow[];
  readonly doorTarget: string | undefined;
  readonly onDoorTarget: (sceneId: string) => void;
  readonly onMode: (mode: PlaceMode) => void;
  readonly onPlaceHere: () => void;
  readonly onSetStartView: () => void;
};

/** Add door, add info point, set the start view (DESIGN §4). Placing also works by keyboard. */
export const EditorToolbar = ({
  mode,
  otherRooms,
  doorTarget,
  onDoorTarget,
  onMode,
  onPlaceHere,
  onSetStartView,
}: EditorToolbarProps) => {
  const { t } = useTranslation();
  const target = otherRooms.find(({ id }) => id === doorTarget);
  const hasOtherRoom = otherRooms.length > 0;
  return (
    <div className="flex flex-col gap-3">
      <div
        role="toolbar"
        aria-label={t('dashboardTours.toolbar.label')}
        className="flex flex-wrap items-end gap-2"
      >
        {hasOtherRoom && (
          <div className="w-56">
            <Field label={t('dashboardTours.toolbar.doorTo')}>
              {(control) => (
                <Select
                  {...control}
                  placeholder={t('dashboardTours.toolbar.doorTo')}
                  options={otherRooms.map(({ id, name }) => ({ value: id, label: name }))}
                  {...(doorTarget !== undefined && { value: doorTarget })}
                  onValueChange={onDoorTarget}
                />
              )}
            </Field>
          </div>
        )}
        <Button
          variant={mode === 'door' ? 'primary' : 'secondary'}
          aria-pressed={mode === 'door'}
          disabled={!hasOtherRoom || target === undefined}
          onClick={() => {
            onMode(mode === 'door' ? 'none' : 'door');
          }}
        >
          <DoorOpen aria-hidden className="size-4" />
          {t('dashboardTours.toolbar.addDoor')}
        </Button>
        <Button
          variant={mode === 'info' ? 'primary' : 'secondary'}
          aria-pressed={mode === 'info'}
          onClick={() => {
            onMode(mode === 'info' ? 'none' : 'info');
          }}
        >
          <Info aria-hidden className="size-4" />
          {t('dashboardTours.toolbar.addInfo')}
        </Button>
        <Button variant="secondary" onClick={onSetStartView}>
          <LocateFixed aria-hidden className="size-4" />
          {t('dashboardTours.toolbar.setStart')}
        </Button>
      </div>
      {!hasOtherRoom && (
        <p className="text-caption text-text-3">{t('dashboardTours.toolbar.noOtherRoom')}</p>
      )}
      {mode !== 'none' && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-input bg-accent/15 p-3 text-body"
        >
          <span className="flex-1">
            {mode === 'door'
              ? t('dashboardTours.toolbar.placingDoor', { room: target?.name ?? '' })
              : t('dashboardTours.toolbar.placingInfo')}
          </span>
          <Button variant="secondary" size="sm" onClick={onPlaceHere}>
            <Crosshair aria-hidden className="size-4" />
            {t('dashboardTours.toolbar.placeHere')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onMode('none');
            }}
          >
            <X aria-hidden className="size-4" />
            {t('dashboardTours.toolbar.stop')}
          </Button>
        </div>
      )}
    </div>
  );
};
