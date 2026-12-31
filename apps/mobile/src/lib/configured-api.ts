import { parseApiUrl } from './api-url';
import { isKitEnabled } from './kit-enabled';

/** The API this build talks to (`EXPO_PUBLIC_API_URL`), or undefined for the samples. */
export const configuredApiUrl = parseApiUrl(process.env.EXPO_PUBLIC_API_URL, {
  isTeamBuild: isKitEnabled,
});
