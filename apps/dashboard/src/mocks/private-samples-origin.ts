const PORT = /^\d{1,5}$/;

/**
 * Where the test tour server (`serve-test-tour` in packages/tour-viewer) serves the private sample
 * houses: only in development, and only on a computer whose `UPLINK_PRIVATE_SAMPLES` points at
 * them. Empty otherwise, so builds, CI and other computers never look for them.
 */
export const privateSamplesOrigin = (env: Readonly<Record<string, string | undefined>>) => {
  if (env.NODE_ENV !== 'development' || !env.UPLINK_PRIVATE_SAMPLES) return '';
  const port = env.TEST_TOUR_PORT ?? '8790';
  if (!PORT.test(port)) throw new Error('TEST_TOUR_PORT is not a port number.');
  return `http://127.0.0.1:${port}`;
};
