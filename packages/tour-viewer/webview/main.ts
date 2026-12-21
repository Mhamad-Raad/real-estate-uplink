import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import '@photo-sphere-viewer/virtual-tour-plugin/index.css';
import './styles.css';
import type { TourCommand } from '@uplink/contracts';
import { describeError, mountTourViewer, webglSupport, type TourViewer } from '../src/viewer.ts';
import { listen, post } from './bridge.ts';

const container = document.getElementById('tour');
let viewer: TourViewer | undefined;

const load = (command: Extract<TourCommand, { type: 'load' }>) => {
  if (!container) return;
  const support = webglSupport();
  if (!support.webgl2) {
    post({ type: 'error', code: 'noWebgl', detail: support.webgl1 ? 'WebGL 1 only' : 'No WebGL' });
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
// Anything the viewer throws later, outside a command, still reaches the app.
window.addEventListener('error', ({ error }: ErrorEvent) => {
  post({ type: 'error', code: 'viewer', detail: describeError(error) });
});
window.addEventListener('unhandledrejection', ({ reason }: PromiseRejectionEvent) => {
  post({ type: 'error', code: 'viewer', detail: describeError(reason) });
});
window.addEventListener(
  'webglcontextlost',
  () => {
    post({ type: 'error', code: 'viewer', detail: 'The WebGL context was lost.' });
  },
  true,
);
post({ type: 'ready' });
