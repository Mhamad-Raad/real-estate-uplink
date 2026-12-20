/** The kit screen is for our team. Store builds do not have it. */
export const isKitEnabled = __DEV__ || process.env.EXPO_PUBLIC_SHOW_KIT === '1';
