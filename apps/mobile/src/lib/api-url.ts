import { mediaUrlParts, mediaUrlSchema } from '@uplink/contracts';

/** The setting's name, for messages; the app itself reads it by its full name below. */
const SETTING = 'EXPO_PUBLIC_API_URL';

/**
 * Checks the address of the API this build talks to: a plain origin such as `https://api.example.com`.
 * Unset or empty, there is none and the app runs on its samples. Only team builds take one until the
 * API has routes for call-back requests and submitted houses: before that, customers could not send
 * them. Plain http is only for a server on the local network. A wrong value stops the build
 * (`app.config.ts`) instead of quietly showing samples.
 */
export const parseApiUrl = (
  value: string | undefined,
  { isTeamBuild }: { readonly isTeamBuild: boolean },
): string | undefined => {
  if (value === undefined || value === '') return undefined;
  if (!isTeamBuild) {
    throw new Error(`${SETTING} is only for team builds (EXPO_PUBLIC_SHOW_KIT=1) for now.`);
  }
  const parts = mediaUrlSchema.safeParse(value).success ? mediaUrlParts(value) : undefined;
  if (parts?.origin !== value) {
    throw new Error(
      `${SETTING} must be an origin without a path or a slash at the end: https, or http on the local network.`,
    );
  }
  return value;
};

/** The host a team build may reach over plain http, or undefined when the API is on https. */
export const plainHttpHost = (apiUrl: string | undefined): string | undefined => {
  const parts = apiUrl === undefined ? undefined : mediaUrlParts(apiUrl);
  return parts === undefined || parts.isHttps ? undefined : parts.host;
};
