import type {
  GyroscopeState,
  Tour,
  TourCommand,
  TourErrorCode,
  ViewerLocale,
} from '@uplink/contracts';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { AppState } from 'react-native';
import { commandScript } from './command-script';
import {
  afterRestart,
  isSameLoad,
  loadCommand,
  NEW_SESSION,
  reactionTo,
  type LoadInput,
  type RestartReason,
  type TourSession,
  type ViewerReaction,
} from './tour-session';

/**
 * A page error; `stopped`: the page died again and again and the tour gave up; `unsafePage`: a
 * team page in a build without the kit, which is refused.
 */
export type TourProblem = TourErrorCode | 'stopped' | 'unsafePage';

export type ViewerBridgeInput = {
  readonly tour: Tour;
  readonly locale: ViewerLocale;
  readonly reduceMotion: boolean;
  readonly onSceneChanged: (sceneId: string) => void;
  readonly onHotspotTapped?: ((hotspotId: string) => void) | undefined;
  readonly onGyroscope?: ((state: GyroscopeState) => void) | undefined;
  readonly onError: (problem: TourProblem, detail: string) => void;
  readonly onRestarted?: ((reason: RestartReason) => void) | undefined;
  /** iOS warned that memory is short; the page switched to small tiles in place. */
  readonly onMemoryWarning?: (() => void) | undefined;
  /** Pictures already on the phone, handed to the page before each load. */
  readonly localFiles?: readonly LocalFile[] | undefined;
};

/** A picture for one media URL of the tour, as a base64 JPEG data URL. */
export type LocalFile = { readonly url: string; readonly data: string };

const NO_FILES: readonly LocalFile[] = [];

/** iOS only: React Native has no memory warning on Android, where a restart does the same. */
const useMemoryWarning = (onWarning: () => void, tellScreen: (() => void) | undefined) => {
  // The newest callbacks, so the listener is added once and never reads an old render.
  const latest = useRef({ onWarning, tellScreen });
  useEffect(() => {
    latest.current = { onWarning, tellScreen };
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('memoryWarning', () => {
      latest.current.onWarning();
      latest.current.tellScreen?.();
    });
    return () => {
      subscription.remove();
    };
  }, []);
};

/** What the bridge needs of the WebView: a way to run the command script in the page. */
export type PageHandle = { readonly injectJavaScript: (script: string) => void };

/** The page's message, as the WebView hands it over. */
export type PageMessage = { readonly nativeEvent: { readonly data: string } };

/** The page in the WebView: sends commands, and loads the tour when it is ready or changes. */
const usePage = (
  load: LoadInput,
  localFiles: readonly LocalFile[],
  session: RefObject<TourSession>,
  webView: RefObject<PageHandle | null>,
) => {
  // What the page has now, or null before it is ready.
  const loaded = useRef<LoadInput | null>(null);
  // The files this page holds already: sent once per page, again only for a new tour.
  const sentFiles = useRef<readonly LocalFile[] | null>(null);
  const send = (command: TourCommand) => {
    webView.current?.injectJavaScript(commandScript(command));
  };
  const sendLoad = () => {
    loaded.current = load;
    if (sentFiles.current !== localFiles) {
      for (const { url, data } of localFiles) send({ type: 'localFile', url, data });
      sentFiles.current = localFiles;
    }
    send(loadCommand(load.tour, load.locale, load, session.current));
  };
  useEffect(() => {
    // The page asks for the first load itself; after that, a change is loaded into it.
    if (loaded.current && !isSameLoad(loaded.current, load)) sendLoad();
  });
  const forget = () => {
    loaded.current = null;
    sentFiles.current = null;
  };
  return { send, sendLoad, forget };
};

/** A WebView whose page process died cannot be used again, so a restart mounts a new one. */
const useRestarts = (
  onRestarted: ViewerBridgeInput['onRestarted'],
  onError: ViewerBridgeInput['onError'],
) => {
  const [generation, setGeneration] = useState(0);
  const [hasStopped, setHasStopped] = useState(false);
  /** Starts a new page, or gives up, and returns the session to carry on with. */
  const restart = (reason: RestartReason, session: TourSession) => {
    const next = afterRestart(session, Date.now());
    if (next.hasStopped) {
      setHasStopped(true);
      onError('stopped', `The viewer page stopped (${reason}).`);
    } else {
      onRestarted?.(reason);
      setGeneration((count) => count + 1);
    }
    return next.session;
  };
  return { generation, hasStopped, restart };
};

type ScreenReaction = Extract<ViewerReaction, { kind: 'hotspotTapped' | 'gyroscope' | 'error' }>;

/** What the page reports that only the screen acts on. */
const tellScreen = (reaction: ScreenReaction, on: Omit<ViewerBridgeInput, keyof LoadInput>) => {
  switch (reaction.kind) {
    case 'hotspotTapped':
      on.onHotspotTapped?.(reaction.hotspotId);
      break;
    case 'gyroscope':
      on.onGyroscope?.(reaction.state);
      break;
    case 'error':
      on.onError(reaction.code, reaction.detail);
      break;
  }
};

type Reactor = {
  readonly page: Pick<ReturnType<typeof usePage>, 'sendLoad'>;
  readonly session: RefObject<TourSession>;
  readonly restart: (reason: RestartReason) => void;
  readonly on: Omit<ViewerBridgeInput, keyof LoadInput>;
};

/** What the app does about each message from the page. */
const react = (reaction: ViewerReaction, { page, session, restart, on }: Reactor) => {
  switch (reaction.kind) {
    case 'load':
      page.sendLoad();
      break;
    case 'sceneChanged':
      session.current = { ...session.current, sceneId: reaction.sceneId };
      on.onSceneChanged(reaction.sceneId);
      break;
    case 'restart':
      restart(reaction.reason);
      break;
    case 'hotspotTapped':
    case 'gyroscope':
    case 'error':
      tellScreen(reaction, on);
      break;
  }
};

/**
 * The app's side of the bridge: loads the tour when the page is ready and again when it changes,
 * and starts a new page, with small tiles, when the old one died.
 */
export const useViewerBridge = (
  { tour, locale, reduceMotion, localFiles = NO_FILES, ...on }: ViewerBridgeInput,
  webView: RefObject<PageHandle | null>,
) => {
  const session = useRef<TourSession>(NEW_SESSION);
  const page = usePage({ tour, locale, reduceMotion }, localFiles, session, webView);
  const restarts = useRestarts(on.onRestarted, on.onError);
  const restart = (reason: RestartReason) => {
    page.forget();
    session.current = restarts.restart(reason, session.current);
  };
  useMemoryWarning(() => {
    session.current = { ...session.current, isLowMemory: true };
    page.send({ type: 'memoryWarning' });
  }, on.onMemoryWarning);
  return {
    generation: restarts.generation,
    hasStopped: restarts.hasStopped,
    onMessage: ({ nativeEvent }: PageMessage) => {
      react(reactionTo(nativeEvent.data), { page, session, restart, on });
    },
    onProcessGone: () => {
      restart('processGone');
    },
    goToScene: (sceneId: string) => {
      page.send({ type: 'goToScene', sceneId });
    },
    setGyroscope: (isOn: boolean) => {
      page.send({ type: 'gyroscope', isOn });
    },
  };
};
