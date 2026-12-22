import type {
  CameraRef,
  GeoJSONSourceRef,
  MapRef,
  PressEventWithFeatures,
} from '@maplibre/maplibre-react-native';
import { duration } from '@uplink/design-tokens';
import { useImperativeHandle, useRef, type Ref } from 'react';
import type { NativeSyntheticEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { City } from './cities';
import { CLUSTER_LAYER, CLUSTER_MAX_ZOOM, MAX_ZOOM } from './pin-layers';
import {
  clusterZoom,
  largestCluster,
  pressedFeature,
  type PressedFeature,
} from './pressed-feature';
import type { MapPin } from './sample-pins';

/** Past the last cluster zoom every pin stands alone, so this zoom always opens a cluster. */
const OPENS_EVERY_CLUSTER = CLUSTER_MAX_ZOOM + 1;

type Cluster = Extract<PressedFeature, { kind: 'cluster' }>;

export type OpenedCluster = { readonly count: number; readonly zoom: number };

/** What a team screen can do with the map, through the same steps as a tap. */
export type CityMapHandle = {
  /** Opens the biggest cluster on screen. False when there is none to open. */
  readonly openLargestCluster: () => Promise<boolean>;
  readonly showPin: (pin: MapPin) => void;
};

type MapActions = {
  readonly ref: Ref<CityMapHandle> | undefined;
  readonly onSelect: (id: string | undefined) => void;
  readonly onClusterOpen: ((opened: OpenedCluster) => void) | undefined;
};

/** Taps on pins and clusters, and the camera moves they lead to. */
export const useMapActions = ({ ref, onSelect, onClusterOpen }: MapActions) => {
  const isStill = useReducedMotion();
  const map = useRef<MapRef>(null);
  const camera = useRef<CameraRef>(null);
  const source = useRef<GeoJSONSourceRef>(null);

  const moveTo = (center: City['center'], zoom: number) => {
    if (isStill) camera.current?.jumpTo({ center, zoom });
    else camera.current?.easeTo({ center, zoom, duration: duration.slow });
  };

  const openCluster = async ({ clusterId, count, lngLat }: Cluster) => {
    onSelect(undefined);
    const expansion = source.current?.getClusterExpansionZoom(clusterId);
    // Without an answer from the map the cluster still opens. A move for a city that is no
    // longer shown goes nowhere: its camera is gone.
    const answer = await (expansion ?? Promise.resolve(OPENS_EVERY_CLUSTER)).catch(
      () => OPENS_EVERY_CLUSTER,
    );
    const zoom = clusterZoom(answer, MAX_ZOOM);
    moveTo(lngLat, zoom);
    onClusterOpen?.({ count, zoom });
  };

  const onPinsPress = (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
    const pressed = pressedFeature(event.nativeEvent.features);
    // A tap on nothing readable falls through to the map, which clears the selection.
    if (pressed) event.stopPropagation();
    if (pressed?.kind === 'pin') onSelect(pressed.id);
    if (pressed?.kind === 'cluster') void openCluster(pressed);
  };

  useImperativeHandle(ref, () => ({
    openLargestCluster: async () => {
      const shown = (await map.current?.queryRenderedFeatures({ layers: [CLUSTER_LAYER] })) ?? [];
      const largest = largestCluster(shown);
      if (largest) await openCluster(largest);
      return largest !== undefined;
    },
    showPin: (pin) => {
      moveTo(pin.lngLat, OPENS_EVERY_CLUSTER);
      onSelect(pin.id);
    },
  }));

  return { map, camera, source, onPinsPress };
};
