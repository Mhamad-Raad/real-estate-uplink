import type { NetworkState } from 'expo-network';

/** True only when the phone is sure. An unknown state does not count as offline. */
export const isOffline = ({ isConnected, isInternetReachable }: NetworkState) =>
  isConnected === false || isInternetReachable === false;
