import type { GyroscopeState } from '@uplink/contracts';
import {
  useCallback,
  useReducer,
  useRef,
  useState,
  type ActionDispatch,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import { haptics } from '@/lib/haptics';
import { storage } from '@/lib/storage';
import { useToast } from '@/ui';
import type { TourViewHandle } from './tour-view';
import { INITIAL_TOUR_STATE, tourReducer, type TourAction, type TourPanel } from './tour-state';
import type { TourProblem } from './use-viewer-bridge';

/** Set once the visitor has seen the hint to move their phone. */
export const GYROSCOPE_HINT_KEY = 'tour.gyroscopeHintSeen';

type Hint = { readonly isShown: boolean; readonly showOnce: () => void; readonly hide: () => void };

/** The first time the visitor follows the phone's movement, a hint says what to do. */
const useGyroscopeHint = (): Hint => {
  const [isShown, setIsShown] = useState(false);
  // The same function every render, so the hint's timer is not started again by other changes.
  const hide = useCallback(() => {
    setIsShown(false);
  }, []);
  return {
    isShown,
    showOnce: () => {
      if (storage.getBoolean(GYROSCOPE_HINT_KEY) === true) return;
      storage.set(GYROSCOPE_HINT_KEY, true);
      setIsShown(true);
    },
    hide,
  };
};

/** What the viewer reports, turned into state, a haptic tap, the hint or a short message. */
const useViewerEvents = (dispatch: ActionDispatch<[TourAction]>, hint: Hint) => {
  const { t } = useTranslation();
  const toast = useToast();
  const lastRoom = useRef<string | null>(null);
  const onLowMemory = () => {
    toast({ text: t('tour.lowMemory'), tone: 'success' });
  };
  const events = {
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
      if (answer === 'on') hint.showOnce();
      else hint.hide();
      if (answer === 'denied') toast({ text: t('tour.gyroscopeDenied'), tone: 'error' });
      if (answer === 'unavailable') toast({ text: t('tour.gyroscopeUnavailable'), tone: 'error' });
    },
    onError: (problem: TourProblem) => {
      dispatch({ type: 'problem', problem });
    },
    onRestarted: () => {
      dispatch({ type: 'restarted' });
      hint.hide();
      onLowMemory();
    },
    onMemoryWarning: onLowMemory,
  };
  const forgetRoom = () => {
    lastRoom.current = null;
  };
  return { events, forgetRoom };
};

/** Everything the tour screen does with the viewer: rooms, panels, info points and the gyroscope. */
export const useTourStage = (viewer: RefObject<TourViewHandle | null>) => {
  const [state, dispatch] = useReducer(tourReducer, INITIAL_TOUR_STATE);
  const hint = useGyroscopeHint();
  const { events, forgetRoom } = useViewerEvents(dispatch, hint);
  return {
    state,
    isHintShown: hint.isShown,
    viewerEvents: events,
    goToRoom: (sceneId: string) => {
      dispatch({ type: 'closePanel' });
      if (sceneId !== state.sceneId) viewer.current?.goToScene(sceneId);
    },
    toggleGyroscope: () => {
      const isOn = state.gyroscope === 'off';
      dispatch({ type: 'gyroscopeAsked', isOn });
      viewer.current?.setGyroscope(isOn);
    },
    hideHint: hint.hide,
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
      forgetRoom();
      hint.hide();
      dispatch({ type: 'retry' });
    },
  };
};
