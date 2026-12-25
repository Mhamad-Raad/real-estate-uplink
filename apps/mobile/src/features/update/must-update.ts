import { useAppConfig } from '@uplink/api-client';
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
 * True once the app config says this build is too old. While the config loads, or when it cannot
 * load, the app opens as usual: an old build is better than no app.
 */
export const useMustUpdate = () => {
  const { data } = useAppConfig();
  const platform = storePlatform();
  return platform !== undefined && mustUpdate(data, platform, Constants.expoConfig?.version);
};
