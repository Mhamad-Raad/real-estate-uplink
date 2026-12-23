'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { Point } from '@uplink/contracts';
import { themes } from '@uplink/design-tokens';
import { createMapStyle } from '@uplink/map-style';
import { Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { useScheme } from '../use-scheme';
import { useUiLocale } from '@/lib/use-ui-locale';

type LocationMapProps = {
  /** Where the pin is now; undefined while the typed position is not valid. */
  readonly point: Point | undefined;
  /** Where the map opens when there is no valid pin. */
  readonly start: Point;
  readonly label: string;
  readonly pinLabel: string;
  readonly onPick: (point: Point) => void;
  /** Called when the map cannot draw, and with false once it has drawn. */
  readonly onFail: (hasFailed: boolean) => void;
};

const ZOOM = 15;

/*
 * The library looks for its worker next to its own file, which the bundler moves. This hands the
 * bundler the worker file, so it is served from our own origin (the policy's worker-src).
 */
setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);
const toPoint = ({ lat, lng }: { lat: number; lng: number }): Point => ({ lat, lng });

/**
 * The house pin on our own map style (the same as the app's). Click to move the pin, or drag it.
 * Pins on a map canvas cannot be reached by keyboard, so the typed position next to it stays the
 * accessible way.
 */
export const LocationMap = ({
  point,
  start,
  label,
  pinLabel,
  onPick,
  onFail,
}: LocationMapProps) => {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const callbacks = useRef({ onPick, onFail });
  const scheme = useScheme();
  const locale = useUiLocale();
  const first = useRef({ center: point ?? start, scheme, locale, pinLabel });

  useEffect(() => {
    callbacks.current = { onPick, onFail };
  }, [onPick, onFail]);

  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    const { center, scheme: firstScheme, locale: firstLocale, pinLabel: firstPin } = first.current;
    let created: MapLibreMap;
    try {
      created = new MapLibreMap({
        container: element,
        style: createMapStyle(themes[firstScheme].color, firstLocale),
        center: [center.lng, center.lat],
        zoom: ZOOM,
      });
    } catch (error) {
      // No WebGL in this browser: the typed position still works.
      reportError(error);
      callbacks.current.onFail(true);
      return undefined;
    }
    const pin = new Marker({ draggable: true, color: themes[firstScheme].color.accent })
      .setLngLat([center.lng, center.lat])
      .addTo(created);
    pin.getElement().setAttribute('aria-label', firstPin);
    pin.on('dragend', () => {
      callbacks.current.onPick(toPoint(pin.getLngLat()));
    });
    created.on('click', (event) => {
      pin.setLngLat(event.lngLat);
      callbacks.current.onPick(toPoint(event.lngLat));
    });
    // After the first draw, an error is one tile or label that did not come; the map still works.
    let hasDrawn = false;
    created.once('load', () => {
      hasDrawn = true;
      callbacks.current.onFail(false);
    });
    created.on('error', ({ error }) => {
      if (hasDrawn) return;
      reportError(error);
      callbacks.current.onFail(true);
    });
    map.current = created;
    marker.current = pin;
    return () => {
      created.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  // The map starts in the first mode and language; later switches redraw it.
  const drawn = useRef(`${scheme}:${locale}`);
  useEffect(() => {
    const look = `${scheme}:${locale}`;
    if (look === drawn.current) return;
    drawn.current = look;
    map.current?.setStyle(createMapStyle(themes[scheme].color, locale));
  }, [scheme, locale]);

  useEffect(() => {
    if (point === undefined) return;
    marker.current?.setLngLat([point.lng, point.lat]);
    if (map.current && !map.current.getBounds().contains([point.lng, point.lat])) {
      map.current.setCenter([point.lng, point.lat]);
    }
  }, [point]);

  // The map draws left to right whatever the page direction; its own controls expect that.
  return (
    <div
      ref={container}
      dir="ltr"
      role="region"
      aria-label={label}
      className="h-80 w-full overflow-hidden rounded-card border border-line bg-surface-2 lg:h-96"
    />
  );
};
