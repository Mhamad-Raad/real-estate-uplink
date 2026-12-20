import { createMMKV } from 'react-native-mmkv';

/** Small values kept on the phone. Nothing secret goes here. */
export const storage = createMMKV();
