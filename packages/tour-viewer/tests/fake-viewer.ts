import {
  events,
  type PanoramaOptions,
  type AbstractPlugin,
  type ViewerConfig,
} from '@photo-sphere-viewer/core';

type PluginClass = {
  readonly id: string;
  new (viewer: unknown, config: unknown): AbstractPlugin;
};
/** The library builds its own events, so their types leave the details out. */
type EventClass = new (...details: readonly unknown[]) => Event;

const emit = (viewer: EventTarget, name: unknown, ...details: readonly unknown[]) => {
  viewer.dispatchEvent(new (name as EventClass)(...details));
};

/** One room being loaded: the test decides when it arrives. */
type Load = {
  readonly panorama: unknown;
  readonly options: PanoramaOptions;
  readonly arrive: () => void;
  readonly fail: (error: Error) => void;
};

const classAndConfig = (entry: unknown) =>
  (Array.isArray(entry) ? entry : [entry, undefined]) as [PluginClass, unknown];

const IDENTITY = {
  elements: Array.from({ length: 16 }, (_, index) => (index % 5 === 0 ? 1 : 0)),
};

/**
 * The viewer without its WebGL drawing, which tests do not have. The plugins on it are the real
 * ones, and `setPanorama` keeps the order of the real one: a newer room ends an older load with
 * `false`, and a room that comes with a position stops every movement when it arrives.
 */
export class FakeViewer extends EventTarget {
  static latest: FakeViewer | undefined;
  /**
   * The library's file loader keeps one list of requests for the whole page: a second request for
   * the same image joins the first one, and ends with it when the first is cancelled.
   */
  static readonly inFlight = new Map<string, Set<() => void>>();
  readonly container: HTMLElement;
  readonly config = { moveInertia: 0, lang: { loadError: '' } };
  readonly children: unknown[] = [];
  readonly state = {};
  readonly panel = { hide: () => undefined };
  readonly loader = { hide: () => undefined };
  readonly navbar = { setCaption: () => undefined };
  readonly renderer = {
    camera: {
      parent: {},
      matrixWorld: IDENTITY,
      matrixWorldInverse: IDENTITY,
      projectionMatrix: IDENTITY,
      layers: { mask: 1 },
    },
  };
  readonly dataHelper = {
    cleanPosition: (position: object) => ({ ...position }),
    sphericalCoordsToVector3: () => undefined,
  };
  /** How long the first images of the rooms next door take. Set before a room arrives. */
  preloading: Promise<void> = Promise.resolve();
  readonly preloaded: string[] = [];
  readonly textureLoader = {
    preloadPanorama: (panorama: { readonly baseUrl: string }) => {
      this.preloaded.push(panorama.baseUrl);
      return this.preloading;
    },
    loadImage: () => Promise.resolve(document.createElement('img')),
  };
  readonly position = { yaw: 0.5, pitch: 0.25 };
  zoomLevel = 0;
  readonly loads: Load[] = [];
  private readonly plugins = new Map<string, AbstractPlugin>();
  private endLoad: ((isDone: boolean) => void) | undefined;
  private cancelRequest: (() => void) | undefined;

  constructor({ container, plugins = [] }: ViewerConfig) {
    super();
    if (!(container instanceof HTMLElement)) throw new Error('The test gives an element.');
    this.container = container;
    // The library warns in the console when a page forgot its styles.
    container.style.setProperty('--psv-virtual-tour-plugin-loaded', 'true');
    FakeViewer.latest = this;
    for (const [Plugin, config] of plugins.map(classAndConfig))
      this.plugins.set(Plugin.id, new Plugin(this, config));
    for (const plugin of this.plugins.values()) plugin.init();
  }

  getPlugin(plugin: string | PluginClass) {
    return this.plugins.get(typeof plugin === 'string' ? plugin : plugin.id);
  }
  getPosition() {
    return this.position;
  }
  getSize() {
    return { width: 390, height: 844 };
  }
  getZoomLevel() {
    return this.zoomLevel;
  }
  zoom(level: number) {
    this.zoomLevel = Math.min(100, Math.max(0, level));
  }
  stopAll() {
    emit(this, events.StopAllEvent);
    return Promise.resolve();
  }
  /** Off while a test holds the drawing back, as a phone does while it is busy. */
  isDrawing = true;
  private needsDrawing = false;
  needsUpdate() {
    this.needsDrawing = true;
    queueMicrotask(() => {
      this.draw();
    });
  }
  /** One turn of the drawing loop, which draws only what changed. */
  private draw() {
    if (!this.isDrawing || !this.needsDrawing) return;
    this.needsDrawing = false;
    emit(this, events.RenderEvent);
  }
  resumeDrawing() {
    this.isDrawing = true;
    this.draw();
  }
  resetIdleTimer() {
    return undefined;
  }
  hideError() {
    return undefined;
  }
  showError() {
    return undefined;
  }
  destroy() {
    this.cancelRequest?.();
    for (const plugin of this.plugins.values()) plugin.destroy();
  }

  /** Joins the request for the same image when there is one, else starts one that can be cancelled. */
  private request(image: string, onCancelled: () => void) {
    const running = FakeViewer.inFlight.get(image);
    if (running) {
      running.add(onCancelled);
      return undefined;
    }
    const waiting = new Set([onCancelled]);
    FakeViewer.inFlight.set(image, waiting);
    // Those waiting hear of it a moment later, and until then new requests still join.
    return () => {
      setTimeout(() => {
        if (FakeViewer.inFlight.get(image) !== waiting) return;
        FakeViewer.inFlight.delete(image);
        for (const cancelled of waiting) cancelled();
      }, 0);
    };
  }

  setPanorama(panorama: unknown, options: PanoramaOptions) {
    this.cancelRequest?.();
    this.cancelRequest = undefined;
    this.endLoad?.(false);
    return new Promise<boolean>((resolve, reject) => {
      this.endLoad = resolve;
      const image = (panorama as { baseUrl: string }).baseUrl;
      let isCancelled = false;
      this.cancelRequest = this.request(image, () => {
        isCancelled = true;
        resolve(false);
      });
      this.loads.push({
        panorama,
        options,
        arrive: () => {
          if (isCancelled) return;
          FakeViewer.inFlight.delete(image);
          if (options.position ?? options.zoom) void this.stopAll();
          queueMicrotask(() => {
            emit(this, events.PanoramaLoadedEvent, {});
            resolve(true);
          });
        },
        fail: (error) => {
          FakeViewer.inFlight.delete(image);
          emit(this, events.PanoramaErrorEvent, panorama, error);
          reject(error);
        },
      });
    });
  }

  /** A finger tap: the library reports it itself and stops the page's own `click`. */
  tap(target: HTMLElement) {
    const at = { clientX: 0, clientY: 0, viewerX: 0, viewerY: 0, yaw: 0, pitch: 0 };
    emit(this, events.ClickEvent, { rightclick: false, target, objects: [], ...at });
  }
}
