import * as Haptics from 'expo-haptics';

// A phone without a vibration motor rejects the call. That is never worth an error.
const ignore = () => undefined;

export const haptics = {
  /** Chips, segments and slider steps. */
  selection: () => void Haptics.selectionAsync().catch(ignore),
  /** Saving a house, walking through a door. */
  light: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(ignore),
  /** A form was sent. */
  success: () =>
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(ignore),
};
