import type {
  CameraRef,
  GeoJSONSourceRef,
  MapRef,
  PressEventWithFeatures,
} from '@maplibre/maplibre-react-native';
import { duration } from '@uplink/design-tokens';
import { useImperativeHandle, useRef, type Ref } from 'react';
import { useWindowDimensions, type NativeSyntheticEvent } from 'react-native';
import { useReduceMotion } from '@/lib/reduce-motion';
import { CLUSTER_LAYER, CLUSTER_MAX_ZOOM, MAX_ZOOM } from './pin-layers';
import {
  clusterZoom,
  firstOfStack,
  largestCluster,
  pressedFeature,
  type PressedFeature,
} from './pressed-feature';
import type { City, PricePin } from './shapes';
import { softCircleWidth } from './soft-circle';
import { useNewestTap } from './use-newest-tap';

/** Past the last cluster zoom every pin stands alone, so this zoom always opens a cluster. */
const OPENS_EVERY_CLUSTER = CLUSTER_MAX_ZOOM + 1;

type Cluster = Extract<PressedFeature, { kind: 'cluster' }>;
type Pin = Extract<PressedFeature, { kind: 'pin' }>;

export type OpenedCluster = { readonly count: number; readonly zoom: number };

/** `stale`: something newer happened, or the map closed, before the answer came. */
export type ClusterResult = 'opened' | 'none' | 'stale';

/** What a team screen can do with the map, through the same steps as a tap. */
export type CityMapHandle = {
  /** Opens the biggest cluster on screen, if there is one. */
  readonly openLargestCluster: () => Promise<ClusterResult>;
  readonly showPin: (pin: PricePin) => void;
};

type MapActions = {
  readonly ref: Ref<CityMapHandle> | undefined;
  readonly pins: readonly PricePin[];
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string | undefined) => void;
  readonly onClusterOpen: ((opened: OpenedCluster) => void) | undefined;
};

type Opening =
  | { readonly kind: 'zoom'; readonly zoom: number }
  | { readonly kind: 'house'; readonly id: string };

/** How a cluster opens: at a closer zoom, or at one of its houses when no zoom can part them. */
const askOpening = async (
  source: GeoJSONSourceRef | null,
  { clusterId, count }: Pick<Cluster, 'clusterId' | 'count'>,
): Promise<Opening> => {
  // Without an answer from the map the cluster still opens.
  const zoom = await source?.getClusterExpansionZoom(clusterId).catch(() => undefined);
  if (zoom !== undefined && zoom < OPENS_EVERY_CLUSTER) return { kind: 'zoom', zoom };
  const houses = await source?.getClusterLeaves(clusterId, count, 0).catch(() => undefined);
  const id = firstOfStack(houses ?? []);
  return id === undefined ? { kind: 'zoom', zoom: OPENS_EVERY_CLUSTER } : { kind: 'house', id };
};

const askLargestCluster = async (map: MapRef | null) => {
  // A map that cannot say what it shows counts as showing no cluster.
  const shown = await map?.queryRenderedFeatures({ layers: [CLUSTER_LAYER] }).catch(() => []);
  return largestCluster(shown ?? []);
};

/** Close up, a soft circle is the ground the visitor taps to close a card. */
const isGround = async (
  map: MapRef | null,
  softRadius: number | undefined,
  screenWidth: number,
) => {
  if (softRadius === undefined) return false;
  // A map that cannot say its zoom opens the house, as a tap on a circle does.
  const zoom = await map?.getZoom().catch(() => undefined);
  return zoom !== undefined && softCircleWidth(softRadius, zoom) > screenWidth;
};

/** The camera, which jumps with Reduce Motion and glides otherwise. */
const useCamera = () => {
  const isStill = useReduceMotion();
  const camera = useRef<CameraRef>(null);
  const moveTo = (center: City['center'], zoom: number) => {
    if (isStill) camera.current?.jumpTo({ center, zoom });
    else camera.current?.easeTo({ center, zoom, duration: duration.slow });
  };
  return { camera, moveTo };
};

/** Taps on pins and clusters, and the camera moves they lead to. */
export const useMapActions = ({ ref, pins, selectedId, onSelect, onClusterOpen }: MapActions) => {
  const { width } = useWindowDimensions();
  const map = useRef<MapRef>(null);
  const { camera, moveTo } = useCamera();
  const source = useRef<GeoJSONSourceRef>(null);
  const { start, select } = useNewestTap({ pins, selectedId, onSelect });

  const openCluster = async ({ clusterId, count, lngLat }: Cluster): Promise<ClusterResult> => {
    const isNewest = start();
    select(undefined);
    const opening = await askOpening(source.current, { clusterId, count });
    if (!isNewest()) return 'stale';
    if (opening.kind === 'house') {
      select(opening.id);
      return 'opened';
    }
    const zoom = clusterZoom(opening.zoom, MAX_ZOOM);
    moveTo(lngLat, zoom);
    onClusterOpen?.({ count, zoom });
    return 'opened';
  };

  const openPin = async ({ id, softRadius }: Pin) => {
    const isNewest = start();
    const isClosing = selectedId !== undefined && (await isGround(map.current, softRadius, width));
    if (isNewest()) select(isClosing ? undefined : id);
  };

  const onMapPress = () => {
    start();
    select(undefined);
  };

  const onPinsPress = (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
    const pressed = pressedFeature(event.nativeEvent.features);
    // A tap on nothing readable falls through to the map, which clears the selection.
    if (pressed) event.stopPropagation();
    if (pressed?.kind === 'pin') void openPin(pressed);
    if (pressed?.kind === 'cluster') void openCluster(pressed);
  };

  useImperativeHandle(ref, () => ({
    openLargestCluster: async (): Promise<ClusterResult> => {
      const isNewest = start();
      const largest = await askLargestCluster(map.current);
      if (!isNewest()) return 'stale';
      return largest ? openCluster(largest) : 'none';
    },
    showPin: (pin) => {
      start();
      moveTo(pin.lngLat, OPENS_EVERY_CLUSTER);
      select(pin.id);
    },
  }));

  return { map, camera, source, onPinsPress, onMapPress };
};
