import type { I18nText } from '@uplink/contracts';
import { placeRoomName } from '@uplink/i18n/messages/place-room-name';
import {
  Pano2vrError,
  type Pano2vrProblem,
  parsePanoXml,
  roomFiles,
  tourFromPano2vr,
} from '@uplink/pano2vr';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import { type TourRule, TourRuleError } from '../domain/tour-errors.ts';
import { ensureFileCounts, type Folder, type FolderRoom } from '../domain/tour-import.ts';

const ruleFor = (problem: Pano2vrProblem): TourRule => {
  switch (problem) {
    case 'too_many_rooms':
    case 'too_many_doors':
      return problem;
    case 'not_pano2vr':
    case 'broken_tour':
    case 'no_rooms':
    case 'unexpected_tiles':
    case 'too_large':
      return 'pano_xml_invalid';
    default:
      return assertNever(problem);
  }
};

const parse = (panoXml: string) => {
  try {
    return parsePanoXml(panoXml);
  } catch (error) {
    if (error instanceof Pano2vrError) throw new TourRuleError(ruleFor(error.code));
    throw error;
  }
};

/** The folder has names in English at most, so Kurdish gets the same until staff write it. */
const nameOf = (name: string | null, place: number): I18nText =>
  name === null ? placeRoomName(place) : { ckb: name, en: name };

/** SHA-256 of a text, as hex. */
export type HashText = (text: string) => string;

export type ReadFolder = {
  readonly folder: Folder;
  /** Each room's files in the order they go into its pack, by the room's key. */
  readonly filesByRoom: ReadonlyMap<string, readonly string[]>;
};

/** The tour a Pano2VR output folder holds, by its `pano.xml`: the only file of it we trust. */
export const readFolder = (panoXml: string, hashText: HashText): ReadFolder => {
  const parsed = parse(panoXml);
  const { startSceneId, scenes } = tourFromPano2vr(parsed);
  const sources = new Map(parsed.rooms.map((room) => [room.id, room]));
  const filesByRoom = new Map<string, readonly string[]>();
  const rooms = scenes.map((scene, index): FolderRoom => {
    const source = sources.get(scene.roomId);
    if (source === undefined) throw new Error('A scene without its room');
    filesByRoom.set(scene.id, roomFiles(source));
    return {
      key: scene.id,
      sourceRoomId: scene.roomId,
      name: nameOf(scene.name, index + 1),
      initialView: scene.initialView,
      links: scene.links,
      faceSize: source.faceSize,
      tileSize: source.tileSize,
      overlap: source.overlap,
    };
  });
  ensureFileCounts([...filesByRoom.values()].map((files) => files.length));
  return { folder: { startSceneKey: startSceneId, hash: hashText(panoXml), rooms }, filesByRoom };
};
