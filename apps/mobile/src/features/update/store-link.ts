import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** This app's page in the phone's store, from `app.config.ts`, or undefined until it has one. */
export const storeLink = (): string | undefined => {
  const config = Constants.expoConfig;
  switch (Platform.OS) {
    case 'ios':
      return config?.ios?.appStoreUrl;
    case 'android':
      return config?.android?.playStoreUrl;
    default:
      return undefined;
  }
};
