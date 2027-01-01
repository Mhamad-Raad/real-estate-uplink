'use client';

import {
  pickText,
  type StaffTourScene,
  staffTourSceneSchema,
  TOUR_LIMITS,
} from '@uplink/contracts';
import type { EditorItem } from '@uplink/tour-viewer';
import { Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/use-locale';
import { Button, cn, Field, Input, LanguageFields } from '@/ui';
import type { DraftAction } from './tour-draft';

type RoomPanelProps = {
  readonly scene: StaffTourScene;
  readonly roomName: (sceneId: string) => string;
  readonly selected: EditorItem | undefined;
  readonly isStart: boolean;
  readonly canEdit: boolean;
  readonly dispatch: (action: DraftAction) => void;
  readonly onSelect: (item: EditorItem) => void;
};

const Section = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="text-body-strong">
        {title}
      </h3>
      {children}
    </section>
  );
};

const isItem = (selected: EditorItem | undefined, item: EditorItem) =>
  selected !== undefined &&
  (selected.kind === 'link'
    ? item.kind === 'link' && item.index === selected.index
    : item.kind === 'hotspot' && item.id === selected.id);

const SelectButton = ({
  isSelected,
  onClick,
}: {
  readonly isSelected: boolean;
  readonly onClick: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Button variant="secondary" size="sm" aria-pressed={isSelected} onClick={onClick}>
      {t(isSelected ? 'dashboardTours.room.selected' : 'dashboardTours.room.select')}
    </Button>
  );
};

const Doors = ({ scene, roomName, selected, canEdit, dispatch, onSelect }: RoomPanelProps) => {
  const { t } = useTranslation();
  if (scene.links.length === 0) {
    return <p className="text-caption text-text-3">{t('dashboardTours.room.noDoors')}</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {scene.links.map((link, index) => {
        const item: EditorItem = { kind: 'link', index };
        const room = roomName(link.to);
        return (
          <li
            // Two doors may lead to the same room, and a door has nothing else that stays.
            key={index}
            className={cn(
              'flex items-center gap-2 rounded-input bg-surface-2 p-2 ps-3',
              isItem(selected, item) && 'outline-2 outline-accent',
            )}
          >
            <span className="min-w-0 flex-1 truncate" dir="auto" title={room}>
              {room}
            </span>
            <SelectButton
              isSelected={isItem(selected, item)}
              onClick={() => {
                onSelect(item);
              }}
            />
            {canEdit && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('dashboardTours.room.removeDoor', { room })}
                onClick={() => {
                  dispatch({ type: 'removeLink', sceneId: scene.id, index });
                }}
              >
                <Trash2 aria-hidden className="size-4 text-danger" />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
};

const InfoPoints = ({ scene, roomName, selected, canEdit, dispatch, onSelect }: RoomPanelProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  if (scene.hotspots.length === 0) {
    return <p className="text-caption text-text-3">{t('dashboardTours.room.noInfo')}</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {scene.hotspots.map((hotspot) => {
        const item: EditorItem = { kind: 'hotspot', id: hotspot.id };
        return (
          <li
            key={hotspot.id}
            className={cn(
              'flex flex-col gap-3 rounded-input bg-surface-2 p-3',
              isItem(selected, item) && 'outline-2 outline-accent',
            )}
          >
            <LanguageFields
              legend={
                hotspot.title.ckb.trim() === ''
                  ? t('dashboardTours.room.untitled')
                  : pickText(hotspot.title, locale)
              }
              labelFor={(language) => t('dashboardTours.room.infoTitleIn', { language })}
              value={hotspot.title}
              maxLength={TOUR_LIMITS.nameLength}
              requiredError={
                hotspot.title.ckb.trim() === ''
                  ? t('dashboardTours.problems.missingInfoTitle', { room: roomName(scene.id) })
                  : undefined
              }
              disabled={!canEdit}
              onChange={(locale, text) => {
                dispatch({
                  type: 'renameHotspot',
                  sceneId: scene.id,
                  hotspotId: hotspot.id,
                  locale,
                  text,
                });
              }}
            />
            <div className="flex flex-wrap gap-2">
              <SelectButton
                isSelected={isItem(selected, item)}
                onClick={() => {
                  onSelect(item);
                }}
              />
              {canEdit && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    dispatch({ type: 'removeHotspot', sceneId: scene.id, hotspotId: hotspot.id });
                  }}
                >
                  <Trash2 aria-hidden className="size-4 text-danger" />
                  {t('dashboardTours.room.removeInfo')}
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
};

/**
 * The floor the room is on. What is typed stays in the field until it is a floor, so a minus sign or
 * an empty field on the way there changes nothing.
 */
const Floor = ({ scene, canEdit, dispatch }: RoomPanelProps) => {
  const { t } = useTranslation();
  const [typed, setTyped] = useState<string>();
  return (
    <Field label={t('dashboardTours.room.floor')} hint={t('dashboardTours.room.floorHint')}>
      {(control) => (
        <Input
          {...control}
          type="number"
          dir="ltr"
          className="w-28"
          disabled={!canEdit}
          value={typed ?? String(scene.floor)}
          onChange={({ currentTarget: { value, valueAsNumber } }) => {
            setTyped(value);
            const floor = staffTourSceneSchema.shape.floor.safeParse(valueAsNumber);
            if (floor.success) {
              dispatch({ type: 'setFloor', sceneId: scene.id, floor: floor.data });
            }
          }}
          onBlur={() => {
            setTyped(undefined);
          }}
        />
      )}
    </Field>
  );
};

/** The room being edited: its names, its floor, its doors and its info points. */
export const RoomPanel = (props: RoomPanelProps) => {
  const { t } = useTranslation();
  const { scene, canEdit, dispatch } = props;
  return (
    <div className="flex flex-col gap-6 rounded-card border border-line bg-surface p-4">
      <LanguageFields
        legend={t('dashboardTours.room.name')}
        labelFor={(language) => t('dashboardTours.room.nameIn', { language })}
        value={scene.name}
        maxLength={TOUR_LIMITS.nameLength}
        requiredError={
          scene.name.ckb.trim() === ''
            ? t('dashboardTours.problems.missingName', { room: t('dashboardTours.rooms.unnamed') })
            : undefined
        }
        disabled={!canEdit}
        onChange={(locale, text) => {
          dispatch({ type: 'rename', sceneId: scene.id, locale, text });
        }}
      />
      <Floor key={scene.id} {...props} />
      {canEdit && !props.isStart && (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => {
            dispatch({ type: 'setStart', sceneId: scene.id });
          }}
        >
          {t('dashboardTours.rooms.makeStart')}
        </Button>
      )}
      <Section title={t('dashboardTours.room.doors')}>
        <Doors {...props} />
      </Section>
      <Section title={t('dashboardTours.room.infoPoints')}>
        <InfoPoints {...props} />
      </Section>
    </div>
  );
};
