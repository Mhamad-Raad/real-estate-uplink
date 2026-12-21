import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import '@photo-sphere-viewer/virtual-tour-plugin/index.css';
import './styles.css';
import type { TourCommand } from '@uplink/contracts';
import { applyBrandColors } from '../src/colors.ts';
import {
  describeError,
  isAbortError,
  isFirstReport,
  mountTourViewer,
  webglSupport,
  type TourViewer,
} from '../src/viewer.ts';
import { listen, post } from './bridge.ts';

type LoadCommand = Extract<TourCommand, { type: 'load' }>;

const start = (container: HTMLElement) => {
  let viewer: TourViewer | undefined;

  const load = (command: LoadCommand) => {
    // Screen readers read the door names in the tour's language.
    document.documentElement.lang = command.locale;
    const support = webglSupport();
    if (!support.webgl2) {
      const detail = support.webgl1 ? 'WebGL 1 only' : 'No WebGL';
      post({ type: 'error', code: 'noWebgl', detail });
      return;
    }
    viewer?.destroy();
    viewer = mountTourViewer(container, command, {
      onSceneChanged: (sceneId) => {
        post({ type: 'sceneChanged', sceneId });
      },
      onHotspotTapped: (sceneId, hotspotId) => {
        post({ type: 'hotspotTapped', sceneId, hotspotId });
      },
      onError: (code, detail) => {
        post({ type: 'error', code, detail });
      },
    });
  };

  const handle = (command: TourCommand) => {
    switch (command.type) {
      case 'load':
        load(command);
        break;
      case 'goToScene':
        viewer?.goToScene(command.sceneId);
        break;
      case 'memoryWarning':
        viewer?.switchToLowMemory();
        break;
    }
  };

  listen((command) => {
    try {
      handle(command);
    } catch (error) {
      post({ type: 'error', code: 'viewer', detail: describeError(error) });
    }
  });
};

applyBrandColors(document.documentElement);
// Anything the viewer throws later, outside a command, still reaches the app.
window.addEventListener('error', ({ error }: ErrorEvent) => {
  post({ type: 'error', code: 'viewer', detail: describeError(error) });
});
window.addEventListener('unhandledrejection', ({ reason }: PromiseRejectionEvent) => {
  // A failed room was already reported by the viewer; a change cut short is no failure.
  if (isAbortError(reason) || !isFirstReport(reason)) return;
  post({ type: 'error', code: 'viewer', detail: describeError(reason) });
});
// The GPU dropped the drawing, most often for memory. The app starts the page again, smaller.
window.addEventListener(
  'webglcontextlost',
  () => {
    post({ type: 'error', code: 'contextLost', detail: 'The WebGL context was lost.' });
  },
  true,
);

const container = document.getElementById('tour');
if (container) {
  start(container);
  post({ type: 'ready' });
} else {
  post({ type: 'error', code: 'viewer', detail: 'The page has no #tour element.' });
}
