import { themes, type Scheme } from '@uplink/design-tokens';
import { createContext, useContext, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

const ForcedScheme = createContext<Scheme | undefined>(undefined);

/** Screens that are dark in both modes (the tour, full-screen photos), as `DESIGN.md` asks. */
export const AlwaysDark = ({ children }: { readonly children: ReactNode }) => (
  <ForcedScheme value="dark">{children}</ForcedScheme>
);

export const useScheme = (): Scheme => {
  const forced = useContext(ForcedScheme);
  const system = useColorScheme();
  return forced ?? (system === 'light' ? 'light' : 'dark');
};

/** The colors, glass and glow of the mode on screen now. */
export const useTheme = () => themes[useScheme()];
