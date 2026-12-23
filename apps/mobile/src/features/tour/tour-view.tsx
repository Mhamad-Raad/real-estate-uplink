import type { GyroscopeState, Tour, ViewerOptions } from '@uplink/contracts';
import { themes } from '@uplink/design-tokens';
import viewerPage, { allowsLocalMedia } from '@uplink/tour-viewer/webview-html';
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { isKitEnabled } from '@/lib/kit-enabled';
import { useLocale } from '@/lib/locale';
import { localTourFiles } from '@/lib/tour-files';
import { isViewerPage, viewerPageUrl } from './command-script';
import { isPageAllowed, type RestartReason } from './tour-session';
import { useViewerBridge, type TourProblem } from './use-viewer-bridge';

const isAllowed = isPageAllowed({
  pageAllowsLocalMedia: allowsLocalMedia,
  isTeamBuild: isKitEnabled,
});

/** Behind the panorama while it loads: the dark background in both modes. */
export const PANORAMA_BACKGROUND = themes.dark.color.bg;

export type TourViewHandle = {
  readonly goToScene: (sceneId: string) => void;
  /** The page answers through `onGyroscope`. */
  readonly setGyroscope: (isOn: boolean) => void;
};

type TourViewProps = {
  /** Keep it the same object between renders; a new one is loaded into the page. */
  readonly tour: Tour;
  readonly options: Pick<ViewerOptions, 'reduceMotion'>;
  readonly onSceneChanged: (sceneId: string) => void;
  readonly onHotspotTapped?: (hotspotId: string) => void;
  readonly onGyroscope?: (state: GyroscopeState) => void;
  readonly onError: (problem: TourProblem, detail: string) => void;
  /** The page was started again with small tiles, where the visitor was. */
  readonly onRestarted?: (reason: RestartReason) => void;
  /** iOS is short of memory; the page switched to small tiles in place. */
  readonly onMemoryWarning?: () => void;
  readonly ref?: Ref<TourViewHandle>;
};

/**
 * The 360° viewer page in a WebView, spoken to only through the typed bridge. A new tour, language
 * or Reduce Motion setting is loaded into the page as it changes. After the tour stopped, give the
 * view a new `key` to start over.
 */
export const TourView = ({ tour, options, ref, ...events }: TourViewProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  // The library's default extra props are `undefined`, which strict types turn into no props.
  const webView = useRef<WebView<object>>(null);
  // Bundled sample rooms travel to the page as data, so no server and no plain http is needed.
  const localFiles = useMemo(() => localTourFiles(tour), [tour]);
  const { generation, hasStopped, onMessage, onProcessGone, goToScene, setGyroscope } =
    useViewerBridge(
      { tour, locale, reduceMotion: options.reduceMotion, localFiles, ...events },
      webView,
    );
  const source = useMemo(() => ({ html: viewerPage, baseUrl: viewerPageUrl(tour) }), [tour]);
  useImperativeHandle(ref, () => ({ goToScene, setGyroscope }));
  // Reported once: callers often pass a new onError on every render.
  const hasReported = useRef(false);
  useEffect(() => {
    if (isAllowed || hasReported.current) return;
    hasReported.current = true;
    events.onError('unsafePage', 'A team viewer page is in a build without the kit.');
  });

  if (hasStopped || !isAllowed) return <View style={styles.view} />;
  return (
    <WebView<object>
      key={generation}
      ref={webView}
      source={source}
      // Every origin reaches the check below, which refuses all but the page. A listed origin would
      // be matched by prefix, and an unlisted one opened in the browser before any check.
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={({ url }) => isViewerPage(url, source.baseUrl)}
      domStorageEnabled
      onMessage={onMessage}
      onRenderProcessGone={onProcessGone}
      onContentProcessDidTerminate={onProcessGone}
      accessibilityLabel={t('tour.label')}
      style={styles.view}
      containerStyle={styles.view}
      allowFileAccess={false}
      setSupportMultipleWindows={false}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      webviewDebuggingEnabled={__DEV__}
    />
  );
};

const styles = StyleSheet.create({ view: { flex: 1, backgroundColor: PANORAMA_BACKGROUND } });
