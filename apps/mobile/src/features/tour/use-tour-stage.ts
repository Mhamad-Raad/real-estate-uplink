import type { GyroscopeState } from '@uplink/contracts';
import { useFocusEffect } from 'expo-router';
import { useCallback, useReducer, useRef, type ActionDispatch, type RefObject } from 'react';
import { haptics } from '@/lib/haptics';
import type { TourViewHandle } from './tour-view';
import { INITIAL_TOUR_STATE, tourReducer, type TourAction, type TourPanel } from './tour-state';
import { useTourNote } from './use-tour-note';
import type { TourProblem } from './use-viewer-bridge';

/** What the viewer reports, turned into state, a haptic tap or a short message. */
const useViewerEvents = (
  dispatch: ActionDispatch<[TourAction]>,
  notes: ReturnType<typeof useTourNote>,
) => {
  const lastRoom = useRef<string | null>(null);
  return {
    onSceneChanging: (sceneId: string) => {
      dispatch({ type: 'sceneChanging', sceneId });
    },
    onSceneChanged: (sceneId: string) => {
      // A door walked through, not the first room or the same room after a restart.
      if (lastRoom.current !== null && lastRoom.current !== sceneId) haptics.light();
      lastRoom.current = sceneId;
      dispatch({ type: 'sceneChanged', sceneId });
    },
    onHotspotTapped: (hotspotId: string) => {
      dispatch({ type: 'hotspotTapped', hotspotId });
    },
    onGyroscope: (answer: GyroscopeState) => {
      dispatch({ type: 'gyroscope', state: answer });
      switch (answer) {
        case 'on':
          notes.showHintOnce();
          break;
        case 'off':
          notes.hideHint();
          break;
        case 'denied':
          notes.show('gyroscopeDenied');
          break;
        case 'unavailable':
          notes.show('gyroscopeUnavailable');
          break;
      }
    },
    onError: (problem: TourProblem) => {
      dispatch({ type: 'problem', problem });
    },
    onRestarted: () => {
      dispatch({ type: 'restarted' });
      notes.hideHint();
    },
    onLowMemory: () => {
      notes.show('lowMemory');
    },
  };
};

/** Everything the tour screen does with the viewer: rooms, panels, info points and the gyroscope. */
export const useTourStage = (viewer: RefObject<TourViewHandle | null>) => {
  const [state, dispatch] = useReducer(tourReducer, INITIAL_TOUR_STATE);
  // A panel is a native modal, which would stay on top of a screen a link opens over the tour.
  useFocusEffect(
    useCallback(
      () => () => {
        dispatch({ type: 'closePanel' });
      },
      [],
    ),
  );
  const notes = useTourNote();
  const viewerEvents = useViewerEvents(dispatch, notes);
  return {
    state,
    note: notes.note,
    viewerEvents,
    goToRoom: (sceneId: string) => {
      // Picking the room on screen while another one is on its way goes back to it.
      if (sceneId === (state.pendingSceneId ?? state.sceneId)) {
        dispatch({ type: 'closePanel' });
        return;
      }
      dispatch({ type: 'roomPicked', sceneId });
      viewer.current?.goToScene(sceneId);
    },
    toggleGyroscope: () => {
      const isOn = state.gyroscope === 'off';
      dispatch({ type: 'gyroscopeAsked', isOn });
      viewer.current?.setGyroscope(isOn);
    },
    hideNote: notes.hide,
    openPanel: (panel: TourPanel) => {
      dispatch({ type: 'openPanel', panel });
    },
    closePanel: () => {
      dispatch({ type: 'closePanel' });
    },
    closeHotspot: () => {
      dispatch({ type: 'closeHotspot' });
    },
    retry: () => {
      notes.hide();
      dispatch({ type: 'retry' });
      viewer.current?.retry();
    },
  };
};
