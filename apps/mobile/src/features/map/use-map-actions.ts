import type {
  CameraRef,
  GeoJSONSourceRef,
  MapRef,
  PressEventWithFeatures,
} from '@maplibre/maplibre-react-native';
import { duration } from '@uplink/design-tokens';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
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

/** Past the last cluster zoom every pin stands alone, so this zoom always opens a cluster. */
const OPENS_EVERY_CLUSTER = CLUSTER_MAX_ZOOM + 1;

type Cluster = Extract<PressedFeature, { kind: 'cluster' }>;
type Pin = Extract<PressedFeature, { kind: 'pin' }>;

export type OpenedCluster = { readonly count: number; readonly zoom: number };

/** `stale`: the map closed (another city, another screen) before the answer came. */
export type ClusterResult = 'opened' | 'none' | 'stale';

/** What a team screen can do with the map, through the same steps as a tap. */
export type CityMapHandle = {
  /** Opens the biggest cluster on screen, if there is one. */
  readonly openLargestCluster: () => Promise<ClusterResult>;
  readonly showPin: (pin: PricePin) => void;
};

type MapActions = {
  readonly ref: Ref<CityMapHandle> | undefined;
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string | undefined) => void;
  readonly onClusterOpen: ((opened: OpenedCluster) => void) | undefined;
};

/** Whether the map has closed. A function, because the map can close while an answer is awaited. */
const useHasClosed = () => {
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  return () => !isOpen.current;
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

/** Taps on pins and clusters, and the camera moves they lead to. */
export const useMapActions = ({ ref, selectedId, onSelect, onClusterOpen }: MapActions) => {
  const isStill = useReduceMotion();
  const { width } = useWindowDimensions();
  const map = useRef<MapRef>(null);
  const camera = useRef<CameraRef>(null);
  const source = useRef<GeoJSONSourceRef>(null);
  const hasClosed = useHasClosed();

  const moveTo = (center: City['center'], zoom: number) => {
    if (isStill) camera.current?.jumpTo({ center, zoom });
    else camera.current?.easeTo({ center, zoom, duration: duration.slow });
  };

  const openCluster = async ({ clusterId, count, lngLat }: Cluster) => {
    onSelect(undefined);
    const opening = await askOpening(source.current, { clusterId, count });
    // An answer for a map that has closed is dropped, so it cannot report or move anything.
    if (hasClosed()) return;
    if (opening.kind === 'house') {
      onSelect(opening.id);
      return;
    }
    const zoom = clusterZoom(opening.zoom, MAX_ZOOM);
    moveTo(lngLat, zoom);
    onClusterOpen?.({ count, zoom });
  };

  const openPin = async ({ id, softRadius }: Pin) => {
    const isClosing = selectedId !== undefined && (await isGround(map.current, softRadius, width));
    if (!hasClosed()) onSelect(isClosing ? undefined : id);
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
      // A map that cannot say what it shows counts as showing no cluster.
      const query = map.current?.queryRenderedFeatures({ layers: [CLUSTER_LAYER] });
      const shown = (await query?.catch(() => [])) ?? [];
      if (hasClosed()) return 'stale';
      const largest = largestCluster(shown);
      if (!largest) return 'none';
      await openCluster(largest);
      return hasClosed() ? 'stale' : 'opened';
    },
    showPin: (pin) => {
      moveTo(pin.lngLat, OPENS_EVERY_CLUSTER);
      onSelect(pin.id);
    },
  }));

  return { map, camera, source, onPinsPress };
};
