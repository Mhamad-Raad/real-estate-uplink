import { SAMPLE_MEDIA_ORIGIN } from '@uplink/contracts/samples/photo-urls';

/**
 * Where sample tours are asked for: a host that cannot exist (`.invalid`), which tests answer
 * themselves, and in `next dev` the private samples on this computer (see
 * `private-samples-origin.ts`). Tours stay on samples until the API serves them, also in API mode.
 */
export const sampleMediaSources = (): readonly string[] => {
  const privateOrigin = process.env.UPLINK_PRIVATE_SAMPLES_ORIGIN ?? '';
  return [SAMPLE_MEDIA_ORIGIN, ...(privateOrigin === '' ? [] : [privateOrigin])];
};
