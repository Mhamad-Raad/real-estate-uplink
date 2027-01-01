/** Why a `pano.xml` was refused. Screens pick their words by it. */
export const PANO2VR_PROBLEMS = [
  /** Not XML, or not the tour file Pano2VR writes. */
  'not_pano2vr',
  /** A tour file whose rooms, start room, start views or doors make no sense. */
  'broken_tour',
  'no_rooms',
  'too_many_rooms',
  'too_many_doors',
  /** A room whose cube tiles are missing, or not laid out the way we read them. */
  'unexpected_tiles',
  /** The file, or what is in it, is far larger than any real tour. */
  'too_large',
] as const;
export type Pano2vrProblem = (typeof PANO2VR_PROBLEMS)[number];

/**
 * The file is refused. The message never quotes the file, so it is safe to log; `room` counts from
 * one in the order of the file.
 */
export class Pano2vrError extends Error {
  readonly code: Pano2vrProblem;
  readonly room: number | null;

  constructor(code: Pano2vrProblem, room: number | null = null) {
    super(`pano.xml refused: ${code}${room === null ? '' : ` (room ${String(room)})`}`);
    this.name = 'Pano2vrError';
    this.code = code;
    this.room = room;
  }
}
