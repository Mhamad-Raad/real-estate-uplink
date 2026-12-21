import type { Tour, TourCommand, TourErrorCode, ViewerLocale } from '@uplink/contracts';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { AppState } from 'react-native';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';
import { commandScript } from './command-script';
import {
  afterRestart,
  loadCommand,
  NEW_SESSION,
  reactionTo,
  type RestartReason,
  type TourSession,
  type ViewerReaction,
} from './tour-session';

/** A page error, or `stopped`: the page died again and again and the tour gave up. */
export type TourProblem = TourErrorCode | 'stopped';

export type ViewerBridgeInput = {
  readonly tour: Tour;
  readonly locale: ViewerLocale;
  readonly reduceMotion: boolean;
  readonly onSceneChanged: (sceneId: string) => void;
  readonly onHotspotTapped?: ((hotspotId: string) => void) | undefined;
  readonly onError: (problem: TourProblem, detail: string) => void;
  readonly onRestarted?: ((reason: RestartReason) => void) | undefined;
};

type Loaded = Pick<ViewerBridgeInput, 'tour' | 'locale' | 'reduceMotion'>;

const isSameLoad = (a: Loaded, b: Loaded) =>
  a.tour === b.tour && a.locale === b.locale && a.reduceMotion === b.reduceMotion;

/** iOS only: React Native has no memory warning on Android, where a restart does the same. */
const useMemoryWarning = (onWarning: () => void) => {
  useEffect(() => {
    const subscription = AppState.addEventListener('memoryWarning', onWarning);
    return () => {
      subscription.remove();
    };
  });
};

/** The page in the WebView: sends commands, and loads the tour when it is ready or changes. */
const usePage = (load: Loaded, session: RefObject<TourSession>) => {
  // The library's default extra props are `undefined`, which strict types turn into no props.
  const webView = useRef<WebView<object>>(null);
  // What the page has now, or null before it is ready.
  const loaded = useRef<Loaded | null>(null);
  const send = (command: TourCommand) => {
    webView.current?.injectJavaScript(commandScript(command));
  };
  const sendLoad = () => {
    loaded.current = load;
    send(loadCommand(load.tour, load.locale, load, session.current));
  };
  useEffect(() => {
    // The page asks for the first load itself; after that, a change is loaded into it.
    if (loaded.current && !isSameLoad(loaded.current, load)) sendLoad();
  });
  const forget = () => {
    loaded.current = null;
  };
  return { webView, send, sendLoad, forget };
};

/** A WebView whose page process died cannot be used again, so a restart mounts a new one. */
const useRestarts = (
  onRestarted: (reason: RestartReason) => void,
  onError: ViewerBridgeInput['onError'],
) => {
  const [generation, setGeneration] = useState(0);
  const [hasStopped, setHasStopped] = useState(false);
  /** Starts a new page, or gives up, and returns the session to carry on with. */
  const restart = (reason: RestartReason, session: TourSession) => {
    const next = afterRestart(session);
    if (next.hasStopped) {
      setHasStopped(true);
      onError('stopped', `The viewer page stopped (${reason}).`);
    } else {
      onRestarted(reason);
      setGeneration((count) => count + 1);
    }
    return next.session;
  };
  return { generation, hasStopped, restart };
};

/**
 * The app's side of the bridge: loads the tour when the page is ready and again when it changes,
 * and starts a new page, with small tiles, when the old one died.
 */
export const useViewerBridge = ({ tour, locale, reduceMotion, ...on }: ViewerBridgeInput) => {
  const session = useRef<TourSession>(NEW_SESSION);
  const page = usePage({ tour, locale, reduceMotion }, session);
  const restarts = useRestarts((reason) => {
    page.forget();
    on.onRestarted?.(reason);
  }, on.onError);
  const restart = (reason: RestartReason) => {
    session.current = restarts.restart(reason, session.current);
  };
  useMemoryWarning(() => {
    session.current = { ...session.current, isLowMemory: true };
    page.send({ type: 'memoryWarning' });
  });

  const react = (reaction: ViewerReaction) => {
    switch (reaction.kind) {
      case 'load':
        page.sendLoad();
        break;
      case 'sceneChanged':
        session.current = { ...session.current, sceneId: reaction.sceneId };
        on.onSceneChanged(reaction.sceneId);
        break;
      case 'hotspotTapped':
        on.onHotspotTapped?.(reaction.hotspotId);
        break;
      case 'restart':
        restart(reaction.reason);
        break;
      case 'error':
        on.onError(reaction.code, reaction.detail);
        break;
    }
  };

  return {
    webView: page.webView,
    generation: restarts.generation,
    hasStopped: restarts.hasStopped,
    onMessage: ({ nativeEvent }: WebViewMessageEvent) => {
      react(reactionTo(nativeEvent.data));
    },
    onProcessGone: () => {
      restart('processGone');
    },
    goToScene: (sceneId: string) => {
      page.send({ type: 'goToScene', sceneId });
    },
  };
};
