import { space } from '@uplink/design-tokens';
import { Image, type ImageProps } from 'expo-image';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

/** How far the photo may move to each side. It is this much wider than its card at both edges. */
export const PARALLAX_REACH = space[6];

type ParallaxPhotoProps = {
  readonly source: NonNullable<ImageProps['source']>;
  /** Points to the right, never more than the reach to either side. */
  readonly shift: SharedValue<number>;
};

/** A card photo that moves a little slower than its card. */
export const ParallaxPhoto = ({ source, shift }: ParallaxPhotoProps) => {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: shift.get() }] }));
  return (
    <Animated.View style={[styles.wide, style]}>
      <Image source={source} contentFit="cover" transition={160} style={styles.photo} />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wide: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: -PARALLAX_REACH,
    end: -PARALLAX_REACH,
  },
  photo: { width: '100%', height: '100%' },
});
