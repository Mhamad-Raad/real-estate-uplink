import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Generated test panoramas. Git ignores this folder; nothing here is committed. */
export const TEST_TOUR_DIR = fileURLToPath(new URL('../.test-tour/', import.meta.url));
export const TEST_TOUR_PORT = Number(process.env.TEST_TOUR_PORT ?? 8790);
/** The private sample houses, outside the repo, when this computer has them. */
const privateSamples = process.env.UPLINK_PRIVATE_SAMPLES ?? '';
export const PRIVATE_SAMPLES_DIR = privateSamples === '' ? undefined : resolve(privateSamples);
export const ROOM_COUNT = 10;
/** Level 0 is 4096 wide in 8 × 4 tiles, level 1 is 8192 wide in 16 × 8. */
export const LEVEL_WIDTHS = [4096, 8192] as const;

export const roomId = (index: number) => `room-${index + 1}`;
