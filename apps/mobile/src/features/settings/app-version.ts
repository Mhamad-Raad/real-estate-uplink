import Constants from 'expo-constants';

/** The version people see in the stores, such as 0.1.0; built into the app from app.config.ts. */
export const appVersion: string | null = Constants.expoConfig?.version ?? null;
