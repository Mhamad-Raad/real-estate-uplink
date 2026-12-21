import { createContext, useContext, type ReactNode } from 'react';

/**
 * How glass is drawn. The app always uses `auto`; the other modes force one path so the team can
 * compare them on a real phone.
 */
export type GlassMode = 'auto' | 'blur' | 'tint' | 'solid';

export const GLASS_MODES: readonly GlassMode[] = ['auto', 'blur', 'tint', 'solid'];

const GlassModeContext = createContext<GlassMode>('auto');

type GlassModeProviderProps = { readonly mode: GlassMode; readonly children: ReactNode };

export const GlassModeProvider = ({ mode, children }: GlassModeProviderProps) => (
  <GlassModeContext value={mode}>{children}</GlassModeContext>
);

export const useGlassMode = () => useContext(GlassModeContext);
