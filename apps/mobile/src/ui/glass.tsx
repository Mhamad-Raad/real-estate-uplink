import { duration, type GlassLevel } from '@uplink/design-tokens';
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReduceTransparency } from '@/lib/reduce-transparency';
import { useTheme } from '@/lib/theme';
import { useGlassMode } from './glass-mode';
import { chooseGlassSurface } from './glass-surface';

// Some iOS 26 versions ship without the glass API and crash when it is used.
const hasLiquidGlass =
  Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

type BlurTarget = RefObject<ComponentRef<typeof View> | null>;

type GlassProps = {
  readonly level: GlassLevel;
  readonly radius?: number;
  /** Set when there is text on the glass. Keeps it readable over any photo. */
  readonly hasText?: boolean;
  /** False fades the glass away and leaves the content, as in a top bar over a photo. */
  readonly isVisible?: boolean;
  /** Android only: the view to blur. Without it Android shows the tint alone, which is faster. */
  readonly blurTarget?: BlurTarget | undefined;
  readonly style?: StyleProp<ViewStyle>;
  readonly children?: ReactNode;
};

/** Which way a glass surface of this level is drawn on this phone, with these settings. */
export const useGlassSurface = (level: GlassLevel, hasBlurTarget: boolean) => {
  const mode = useGlassMode();
  const isReduceTransparency = useReduceTransparency();
  const { glass } = useTheme();
  const canBlur = glass[level].blur > 0 && (Platform.OS === 'ios' || hasBlurTarget);
  return chooseGlassSurface({ mode, hasLiquidGlass, isReduceTransparency, canBlur });
};

/** The one glass surface of the app: Liquid Glass, blur or solid, whatever the phone allows. */
export const Glass = ({
  level,
  radius = 0,
  hasText = false,
  isVisible = true,
  blurTarget,
  style,
  children,
}: GlassProps) => {
  const surface = useGlassSurface(level, blurTarget !== undefined);
  const { color, glass, solidGlass, scheme } = useTheme();
  const token = glass[level];
  const shape = { borderRadius: radius };

  if (surface === 'liquid') {
    return (
      <GlassView
        colorScheme={scheme}
        glassEffectStyle={{
          style: isVisible ? token.native : 'none',
          animate: true,
          animationDuration: duration.base / 1000,
        }}
        isInteractive={token.interactive}
        {...('nativeTint' in token && isVisible && { tintColor: token.nativeTint })}
        style={[shape, style]}
      >
        {hasText && isVisible && (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              shape,
              { backgroundColor: token.nativeScrim ?? color.scrim },
            ]}
          />
        )}
        {children}
      </GlassView>
    );
  }

  const isSolid = surface === 'solid';
  const { tint, border } = isSolid ? solidGlass : token;
  return (
    <View style={[shape, styles.clip, style]}>
      {isVisible && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {surface === 'blur' && (
            <BlurView
              intensity={token.blur * 2}
              tint={scheme}
              style={StyleSheet.absoluteFill}
              {...(blurTarget && { blurTarget, blurMethod: 'dimezisBlurViewSdk31Plus' as const })}
            />
          )}
          {hasText && !isSolid && (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim }]} />
          )}
          <View
            style={[
              StyleSheet.absoluteFill,
              shape,
              styles.edge,
              { backgroundColor: tint, borderColor: border },
            ]}
          />
        </View>
      )}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  edge: { borderWidth: 1 },
});
