import { focusManager, onlineManager } from '@uplink/api-client';
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { AppState } from 'react-native';
import { isOffline } from './is-offline';

/**
 * Reads old data again when the app comes back to the front and when the internet returns. Called
 * once, when the app starts; the managers keep one listener each, also after a code reload.
 */
export const refreshWithThePhone = () => {
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener('change', (state) => {
      setFocused(state === 'active');
    });
    return () => {
      subscription.remove();
    };
  });
  onlineManager.setEventListener((setOnline) => {
    let hasNews = false;
    const subscription = addNetworkStateListener((state) => {
      hasNews = true;
      setOnline(!isOffline(state));
    });
    // The listener tells only changes, and the app may have started with no internet.
    getNetworkStateAsync().then(
      (state) => {
        if (!hasNews) setOnline(!isOffline(state));
      },
      // This phone cannot say, so it counts as online until the listener tells otherwise.
      () => undefined,
    );
    return () => {
      hasNews = true;
      subscription.remove();
    };
  });
};
