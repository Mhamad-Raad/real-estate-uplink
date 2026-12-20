import { themes, type Scheme } from '@uplink/design-tokens';
import { useColorScheme } from 'react-native';

export const useScheme = (): Scheme => (useColorScheme() === 'light' ? 'light' : 'dark');

/** The colors, glass and glow of the mode on screen now. */
export const useTheme = () => themes[useScheme()];
