import { z } from 'zod';

export const pointSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/** A map view: west, south, east and north edges in degrees. */
export const bboxSchema = z
  .strictObject({
    west: z.number().min(-180).max(180),
    south: z.number().min(-90).max(90),
    east: z.number().min(-180).max(180),
    north: z.number().min(-90).max(90),
  })
  .refine(({ west, east, south, north }) => west < east && south < north, {
    error: 'The box must have its west edge before its east edge and its south below its north.',
  });

export type Point = z.infer<typeof pointSchema>;
export type Bbox = z.infer<typeof bboxSchema>;

export const isInBbox = ({ lat, lng }: Point, { west, south, east, north }: Bbox) =>
  lng >= west && lng <= east && lat >= south && lat <= north;

/** How far from the real place an approximate location may be shown, in metres. */
export const APPROXIMATE_RADIUS_M = 300;
const METRES_PER_DEGREE = 111_320;
const STEP = APPROXIMATE_RADIUS_M / METRES_PER_DEGREE;

/**
 * Snaps a point to a grid of about 300 m, so a hidden house cannot be found from its pin. Every
 * house in the same cell gets the same point.
 */
export const approximatePoint = ({ lat, lng }: Point): Point => {
  const snappedLat = Math.round(lat / STEP) * STEP;
  const lngStep = STEP / Math.cos((snappedLat * Math.PI) / 180);
  return {
    lat: Number(snappedLat.toFixed(6)),
    lng: Number((Math.round(lng / lngStep) * lngStep).toFixed(6)),
  };
};
