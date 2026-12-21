import {
  parseTourEvent,
  type Tour,
  type TourCommand,
  type TourErrorCode,
  type ViewerOptions,
} from '@uplink/contracts';
import viewerPage from '@uplink/tour-viewer/webview-html';
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { commandScript, isViewerPage, viewerPageUrl } from './command-script';

// The library's default extra props are `undefined`, which strict types turn into no props at all.
type ViewerWebView = WebView<object>;

/** The canvas behind the panorama, black in light and dark mode alike. */
export const PANORAMA_BACKGROUND = '#000';

export type TourViewHandle = { readonly goToScene: (sceneId: string) => void };

type TourViewProps = {
  readonly tour: Tour;
  readonly options: Omit<ViewerOptions, 'lowMemory'>;
  readonly onSceneChanged: (sceneId: string) => void;
  readonly onHotspotTapped?: (hotspotId: string) => void;
  readonly onError: (code: TourErrorCode, detail: string) => void;
  readonly ref?: Ref<TourViewHandle>;
};

/** The 360° viewer page in a WebView, spoken to only through the typed bridge. */
export const TourView = ({
  tour,
  options,
  onSceneChanged,
  onHotspotTapped,
  onError,
  ref,
}: TourViewProps) => {
  const { t } = useTranslation();
  const webView = useRef<ViewerWebView>(null);
  const sceneId = useRef<string | undefined>(undefined);
  const isLowMemory = useRef(false);
  const pageUrl = useMemo(() => viewerPageUrl(tour), [tour]);
  const send = (command: TourCommand) => {
    webView.current?.injectJavaScript(commandScript(command));
  };
  const switchToLowMemory = () => {
    isLowMemory.current = true;
    send({ type: 'memoryWarning' });
  };
  // The page was killed, most often for memory: load it again with small tiles where we were.
  const reloadSmaller = (reason: string) => {
    isLowMemory.current = true;
    onError('viewer', reason);
    webView.current?.reload();
  };

  useImperativeHandle(ref, () => ({
    goToScene: (id) => {
      send({ type: 'goToScene', sceneId: id });
    },
  }));
  useEffect(() => {
    const subscription = AppState.addEventListener('memoryWarning', switchToLowMemory);
    return () => {
      subscription.remove();
    };
  });

  const onMessage = ({ nativeEvent }: WebViewMessageEvent) => {
    const result = parseTourEvent(nativeEvent.data);
    if (!result.ok) {
      onError('message', result.reason);
      return;
    }
    const event = result.message;
    switch (event.type) {
      case 'ready':
        send({
          type: 'load',
          tour,
          sceneId: sceneId.current,
          options: { ...options, lowMemory: isLowMemory.current },
        });
        break;
      case 'sceneChanged':
        sceneId.current = event.sceneId;
        onSceneChanged(event.sceneId);
        break;
      case 'hotspotTapped':
        onHotspotTapped?.(event.hotspotId);
        break;
      case 'error':
        onError(event.code, event.detail ?? '');
        break;
    }
  };

  return (
    <WebView<object>
      ref={webView}
      source={{ html: viewerPage, baseUrl: pageUrl }}
      // The list holds origins; a URL whose origin is not listed opens in the browser instead.
      originWhitelist={[new URL(pageUrl).origin, 'about:blank']}
      onShouldStartLoadWithRequest={({ url }) => isViewerPage(url, pageUrl)}
      domStorageEnabled
      onMessage={onMessage}
      onRenderProcessGone={() => {
        reloadSmaller('The viewer page was stopped by Android.');
      }}
      onContentProcessDidTerminate={() => {
        reloadSmaller('The viewer page was stopped by iOS.');
      }}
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
