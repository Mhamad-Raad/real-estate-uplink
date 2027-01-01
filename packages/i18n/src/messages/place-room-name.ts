import type { I18nText } from '@uplink/contracts';
import { tourImport as ar } from './ar/tour-import.ts';
import { tourImport as ckb } from './ckb/tour-import.ts';
import { tourImport as en } from './en/tour-import.ts';

type RoomWords = { readonly tourImport: { readonly room: string } };

/**
 * The name of a tour's room that came without one, by its place in the tour (from 1), in every
 * language. An entry of its own, so the sample data does not load every word of the apps.
 */
export const placeRoomName = (place: number): I18nText => {
  const named = ({ tourImport }: RoomWords) => tourImport.room.replace('{{number}}', String(place));
  return { ckb: named(ckb), ar: named(ar), en: named(en) };
};
