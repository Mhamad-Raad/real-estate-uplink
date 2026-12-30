import { isUplinkApiError, useAppConfig } from '@uplink/api-client';
import { type AppConfig, isBelowVersion, type Platform as StorePlatform } from '@uplink/contracts';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** Whether this build is older than the lowest version the API still allows on this platform. */
export const mustUpdate = (
  config: Pick<AppConfig, 'minSupportedVersion'> | undefined,
  platform: StorePlatform,
  version: string | undefined,
) => {
  const minimum = config?.minSupportedVersion[platform];
  if (minimum === undefined || version === undefined) return false;
  return isBelowVersion(version, minimum);
};

const storePlatform = (): StorePlatform | undefined => {
  switch (Platform.OS) {
    case 'ios':
    case 'android':
      return Platform.OS;
    default:
      return undefined;
  }
};

/**
 * True once the app config says this build is too old, or the API refuses it outright. A copy kept
 * from an earlier start counts until a fresh config replaces it. With neither, the app opens as
 * usual: an old build is better than no app.
 */
export const useMustUpdate = () => {
  const { data, error } = useAppConfig();
  const platform = storePlatform();
  // Newer than any copy, which must not hide it.
  if (isUplinkApiError(error) && error.code === 'UPDATE_REQUIRED') return true;
  return platform !== undefined && mustUpdate(data, platform, Constants.expoConfig?.version);
};
