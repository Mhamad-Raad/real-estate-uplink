'use client';

import {
  localizeTour,
  type StaffTour,
  type StaffTourScene,
  type TourWrite,
  type ViewDirection,
} from '@uplink/contracts';
import type { EditorItem } from '@uplink/tour-viewer';
import dynamic from 'next/dynamic';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useLocale } from '@/lib/use-locale';
import { Skeleton, toast } from '@/ui';
import { EditorHeader } from './editor-header';
import { EditorToolbar, type PlaceMode } from './editor-toolbar';
import type { PanoramaHandle } from './panorama-editor';
import { ProblemList } from './problem-list';
import { RoomList, type RoomRow } from './room-list';
import { RoomPanel } from './room-panel';
import { type DraftAction, placement } from './tour-draft';
import { useTourEditor } from './use-tour-editor';

const PanoramaEditor = dynamic(
  () => import('./panorama-editor').then((module) => module.PanoramaEditor),
  { ssr: false, loading: () => <Skeleton className="aspect-video w-full rounded-card" /> },
);

type TourWorkspaceProps = {
  readonly listingId: string;
  readonly code: string;
  readonly saved: StaffTour;
  readonly reload: () => Promise<StaffTour | null | undefined>;
};

type SidePanelProps = {
  readonly draft: TourWrite;
  readonly scene: StaffTourScene;
  readonly rooms: readonly RoomRow[];
  readonly roomName: (sceneId: string) => string;
  readonly selected: EditorItem | undefined;
  readonly canEdit: boolean;
  readonly dispatch: (action: DraftAction) => void;
  readonly onSelectRoom: (sceneId: string) => void;
  readonly onSelectItem: (item: EditorItem) => void;
};

/** The rooms in order, and the one being edited. */
const SidePanel = ({
  draft,
  scene,
  rooms,
  roomName,
  selected,
  canEdit,
  dispatch,
  onSelectRoom,
  onSelectItem,
}: SidePanelProps) => (
  <aside className="flex flex-col gap-6" aria-label={roomName(scene.id)}>
    <RoomList
      rooms={rooms}
      startId={draft.startSceneId}
      selectedId={scene.id}
      canEdit={canEdit}
      onSelect={onSelectRoom}
      onMove={(from, to) => {
        dispatch({ type: 'move', from, to });
      }}
    />
    <RoomPanel
      scene={scene}
      roomName={roomName}
      selected={selected}
      isStart={scene.id === draft.startSceneId}
      canEdit={canEdit}
      dispatch={dispatch}
      onSelect={onSelectItem}
    />
  </aside>
);

/** The tour as the editor shows it, in the page's language, with a name for every room. */
const useRoomNames = (draft: TourWrite) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const shown = useMemo(() => localizeTour(draft, locale), [draft, locale]);
  const roomName = (id: string) => {
    const name = shown.scenes.find((scene) => scene.id === id)?.name.trim() ?? '';
    return name === '' ? t('dashboardTours.rooms.unnamed') : name;
  };
  return { shown, roomName, rooms: draft.scenes.map(({ id }) => ({ id, name: roomName(id) })) };
};

/** The tour editor: a full-width panorama with a toolbar, and a side panel of rooms (DESIGN §4). */
export const TourWorkspace = ({ listingId, code, saved, reload }: TourWorkspaceProps) => {
  const { t } = useTranslation();
  const canEdit = useCan('buildTours');
  const canPublish = useCan('publish');
  const editor = useTourEditor(listingId, saved, reload);
  const { draft, dispatch } = editor;
  const [sceneId, setSceneId] = useState(draft.startSceneId);
  const [selected, setSelected] = useState<EditorItem>();
  const [mode, setMode] = useState<PlaceMode>('none');
  const [doorTarget, setDoorTarget] = useState<string>();
  const panorama = useRef<PanoramaHandle | null>(null);

  const { shown, roomName, rooms } = useRoomNames(draft);
  const scene = draft.scenes.find(({ id }) => id === sceneId) ?? draft.scenes[0];
  if (!scene) return null;
  const otherRooms = rooms.filter(({ id }) => id !== scene.id);
  const target = otherRooms.some(({ id }) => id === doorTarget) ? doorTarget : otherRooms[0]?.id;

  const selectRoom = (id: string) => {
    setSceneId(id);
    setSelected(undefined);
    setMode('none');
  };

  const place = (at: ViewDirection) => {
    const placed = placement(mode, scene, target, at);
    if (placed) {
      dispatch(placed.action);
      setSelected(placed.item);
    }
    setMode('none');
  };

  const setStartView = () => {
    dispatch({
      type: 'setStartView',
      sceneId: scene.id,
      view: panorama.current?.view() ?? scene.initialView,
    });
    toast.success(t('dashboardTours.toolbar.startSet', { room: roomName(scene.id) }));
  };

  return (
    <>
      <EditorHeader
        code={code}
        saved={saved}
        preview={shown}
        editor={editor}
        canEdit={canEdit}
        canPublish={canPublish}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {canEdit && (
            <EditorToolbar
              mode={mode}
              otherRooms={otherRooms}
              doorTarget={target}
              onDoorTarget={setDoorTarget}
              onMode={setMode}
              onPlaceHere={() => {
                place(panorama.current?.view() ?? scene.initialView);
              }}
              onSetStartView={setStartView}
            />
          )}
          <PanoramaEditor
            tour={shown}
            sceneId={scene.id}
            selected={selected}
            label={t('dashboardTours.panorama.label', { room: roomName(scene.id) })}
            isPlacing={mode !== 'none'}
            onPick={(at) => {
              if (mode !== 'none') place(at);
            }}
            onItemSelected={setSelected}
            onReady={(handle) => {
              panorama.current = handle;
            }}
          />
          <ProblemList problems={editor.problems} roomName={roomName} />
        </div>
        <SidePanel
          draft={draft}
          scene={scene}
          rooms={rooms}
          roomName={roomName}
          selected={selected}
          canEdit={canEdit}
          dispatch={dispatch}
          onSelectRoom={selectRoom}
          onSelectItem={(item) => {
            setSelected(item);
            const direction =
              item.kind === 'link'
                ? scene.links[item.index]
                : scene.hotspots.find(({ id }) => id === item.id);
            if (direction) panorama.current?.lookAt({ yaw: direction.yaw, pitch: direction.pitch });
          }}
        />
      </div>
    </>
  );
};
