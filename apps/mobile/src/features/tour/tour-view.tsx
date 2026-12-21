import type { Tour, ViewerOptions } from '@uplink/contracts';
import { themes } from '@uplink/design-tokens';
import viewerPage from '@uplink/tour-viewer/webview-html';
import { useImperativeHandle, useMemo, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useLocale } from '@/lib/locale';
import { isViewerPage, viewerPageUrl } from './command-script';
import type { RestartReason } from './tour-session';
import { useViewerBridge, type TourProblem } from './use-viewer-bridge';

/** Behind the panorama while it loads: the dark background in both modes. */
export const PANORAMA_BACKGROUND = themes.dark.color.bg;

export type TourViewHandle = { readonly goToScene: (sceneId: string) => void };

type TourViewProps = {
  /** Keep it the same object between renders; a new one is loaded into the page. */
  readonly tour: Tour;
  readonly options: Pick<ViewerOptions, 'reduceMotion'>;
  readonly onSceneChanged: (sceneId: string) => void;
  readonly onHotspotTapped?: (hotspotId: string) => void;
  readonly onError: (problem: TourProblem, detail: string) => void;
  /** The page was started again with small tiles, where the visitor was. */
  readonly onRestarted?: (reason: RestartReason) => void;
  readonly ref?: Ref<TourViewHandle>;
};

/**
 * The 360° viewer page in a WebView, spoken to only through the typed bridge. A new tour, language
 * or Reduce Motion setting is loaded into the page as it changes.
 */
export const TourView = ({ tour, options, ref, ...events }: TourViewProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const { webView, generation, hasStopped, onMessage, onProcessGone, goToScene } = useViewerBridge({
    tour,
    locale,
    reduceMotion: options.reduceMotion,
    ...events,
  });
  const pageUrl = useMemo(() => viewerPageUrl(tour), [tour]);
  useImperativeHandle(ref, () => ({ goToScene }));

  if (hasStopped) return <View style={styles.view} />;
  return (
    <WebView<object>
      key={generation}
      ref={webView}
      source={{ html: viewerPage, baseUrl: pageUrl }}
      // The list holds origins; a URL whose origin is not listed opens in the browser instead.
      originWhitelist={[new URL(pageUrl).origin, 'about:blank']}
      onShouldStartLoadWithRequest={({ url }) => isViewerPage(url, pageUrl)}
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
