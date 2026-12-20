import { duration, type GlassLevel } from '@uplink/design-tokens';
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/lib/theme';
import { useReduceTransparency } from './use-reduce-transparency';

// Some iOS 26 versions ship without the glass API and crash when it is used.
const hasLiquidGlass =
  Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

type GlassProps = {
  readonly level: GlassLevel;
  readonly radius?: number;
  /** Set when there is text on the glass. Keeps it readable over any photo. */
  readonly hasText?: boolean;
  /** False fades the glass away and leaves the content, as in a top bar over a photo. */
  readonly isVisible?: boolean;
  /** Android only: the view to blur. Without it Android shows the tint alone, which is faster. */
  readonly blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  readonly style?: StyleProp<ViewStyle>;
  readonly children?: ReactNode;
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
  const isSolid = useReduceTransparency();
  const { color, glass, solidGlass, scheme } = useTheme();
  const token = glass[level];
  const scrim = { backgroundColor: color.scrim };
  const shape = { borderRadius: radius };

  if (hasLiquidGlass && !isSolid) {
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
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, shape, scrim]} />
        )}
        {children}
      </GlassView>
    );
  }

  const surface = isSolid ? solidGlass : token;
  const canBlur = !isSolid && token.blur > 0 && (Platform.OS === 'ios' || blurTarget);
  return (
    <View style={[shape, styles.clip, style]}>
      {isVisible && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {canBlur && (
            <BlurView
              intensity={token.blur * 2}
              tint={scheme}
              style={StyleSheet.absoluteFill}
              {...(blurTarget && { blurTarget, blurMethod: 'dimezisBlurViewSdk31Plus' as const })}
            />
          )}
          {hasText && !isSolid && <View style={[StyleSheet.absoluteFill, scrim]} />}
          <View
            style={[
              StyleSheet.absoluteFill,
              shape,
              styles.edge,
              { backgroundColor: surface.tint, borderColor: surface.border },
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
