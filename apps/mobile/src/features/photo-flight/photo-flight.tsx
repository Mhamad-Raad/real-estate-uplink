import { duration } from '@uplink/design-tokens';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { photoSource } from '@/lib/photo-source';
import { frameAt, photoBox, scalesAt, type Rect } from './flight-path';
import { endFlightById, useFlightStore, type Flight } from './flight-store';
import { heroHeight } from './hero-size';

/** The photo blends in over the card in the first part of the way. */
const BLEND_IN = 0.15;
/** A page this slow, or one that never opened, has not taken the photo over: show what is below. */
const LONGEST_FLIGHT = 4000;

/** Fades the photo out once it has arrived and the page shows its own, or took too long to. */
const useFlightEnd = ({ id, hasLanded }: Flight, hasArrived: boolean) => {
  const opacity = useSharedValue(1);
  const [isLate, setIsLate] = useState(false);
  const isOver = isLate || (hasArrived && hasLanded);
  useEffect(() => {
    if (!isOver) return;
    // The page's own photo fades in first, or the background would show through both.
    opacity.set(
      withDelay(
        duration.fast,
        withTiming(0, { duration: duration.fast }, () => {
          scheduleOnRN(endFlightById, id);
        }),
      ),
    );
  }, [id, isOver, opacity]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLate(true);
    }, LONGEST_FLIGHT);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return opacity;
};

const useFlightStyles = (flight: Flight, to: Rect, growth: number) => {
  const { from, corner } = flight;
  const [hasArrived, setHasArrived] = useState(false);
  const progress = useSharedValue(0);
  const opacity = useFlightEnd(flight, hasArrived);
  useEffect(() => {
    progress.set(
      withTiming(1, { duration: duration.slow, easing: Easing.out(Easing.cubic) }, () => {
        scheduleOnRN(setHasArrived, true);
      }),
    );
  }, [progress]);
  const frame = useAnimatedStyle(() => {
    const t = progress.get();
    const now = frameAt(from, to, t);
    const { scaleX, scaleY } = scalesAt(now, to, growth, t);
    return {
      opacity: opacity.get() * interpolate(t, [0, BLEND_IN], [0, 1], 'clamp'),
      borderRadius: ((1 - t) * corner) / scaleX,
      transform: [
        { translateX: now.x + (now.width - to.width) / 2 },
        { translateY: now.y + (now.height - to.height) / 2 },
        { scaleX },
        { scaleY },
      ],
    };
  });
  const photo = useAnimatedStyle(() => {
    const t = progress.get();
    const { photoScaleX, photoScaleY } = scalesAt(frameAt(from, to, t), to, growth, t);
    return { transform: [{ scaleX: photoScaleX }, { scaleY: photoScaleY }] };
  });
  return { frame, photo };
};

const FlyingPhoto = ({ flight }: { readonly flight: Flight }) => {
  const { width } = useWindowDimensions();
  const to: Rect = { x: 0, y: 0, width, height: heroHeight(width) };
  const { growth, ...size } = photoBox(flight.photo, flight.from, to);
  const animated = useFlightStyles(flight, to, growth);
  return (
    <Animated.View
      style={[styles.frame, { width: to.width, height: to.height }, animated.frame]}
      testID="photo-flight"
    >
      <Animated.View style={[size, animated.photo]}>
        <Image source={photoSource(flight.photo)} contentFit="cover" style={styles.photo} />
      </Animated.View>
    </Animated.View>
  );
};

/**
 * The card to house page transition: over every screen, the card's photo moves and grows into the
 * hero photo while the page fades in below it. It never takes a touch.
 */
export const PhotoFlight = () => {
  const flight = useFlightStore((state) => state.flight);
  if (!flight) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.sky}
    >
      <FlyingPhoto key={flight.id} flight={flight} />
    </View>
  );
};

const styles = StyleSheet.create({
  // Screen positions are physical, so nothing here mirrors in right-to-left.
  sky: { ...StyleSheet.absoluteFill, direction: 'ltr' },
  frame: {
    position: 'absolute',
    top: 0,
    start: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: '100%', height: '100%' },
});
