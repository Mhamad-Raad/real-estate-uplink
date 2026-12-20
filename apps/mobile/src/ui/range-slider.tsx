import { minTouchTarget, radius, space } from '@uplink/design-tokens';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptics } from '@/lib/haptics';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';
import { moveEnd, toFraction, toValue, type Range, type RangeEnd, type Scale } from './range';

const THUMB = 28;
const FORWARD = I18nManager.isRTL ? -1 : 1;

type ThumbProps = {
  readonly label: string;
  readonly text: string;
  readonly fraction: number;
  readonly trackWidth: number;
  readonly onMove: (fraction: number) => void;
  readonly onStep: (direction: 1 | -1) => void;
};

const Thumb = ({ label, text, fraction, trackWidth, onMove, onStep }: ThumbProps) => {
  const styles = useStyles();
  const start = useSharedValue(0);
  const pan = usePanGesture({
    // Vertical moves belong to the list around the slider.
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onActivate: () => {
      'worklet';
      start.set(fraction);
    },
    onUpdate: ({ translationX }) => {
      'worklet';
      if (trackWidth > 0) scheduleOnRN(onMove, start.get() + (translationX * FORWARD) / trackWidth);
    },
  });
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          onStep(nativeEvent.actionName === 'increment' ? 1 : -1);
        }}
        style={[styles.touch, { start: fraction * trackWidth }]}
      >
        <View style={styles.thumb} />
      </Animated.View>
    </GestureDetector>
  );
};

type RangeSliderProps = Scale & {
  readonly label: string;
  readonly value: Range;
  readonly onChange: (value: Range) => void;
  readonly formatValue: (value: number) => string;
};

export const RangeSlider = ({
  label,
  value,
  onChange,
  formatValue,
  min,
  max,
  step,
}: RangeSliderProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const [width, setWidth] = useState(0);
  const scale = { min, max, step };
  const trackWidth = Math.max(width - THUMB, 0);
  const [low, high] = value;

  const move = (end: RangeEnd, next: number) => {
    const moved = moveEnd(value, end, next, scale);
    if (moved[end] === value[end]) return;
    haptics.selection();
    onChange(moved);
  };
  const thumb = (end: RangeEnd) => ({
    label: `${label}, ${t(end === 0 ? 'range.from' : 'range.to')}`,
    text: formatValue(value[end]),
    fraction: toFraction(value[end], scale),
    trackWidth,
    onMove: (fraction: number) => {
      move(end, toValue(fraction, scale));
    },
    onStep: (direction: 1 | -1) => {
      move(end, value[end] + direction * step);
    },
  });
  const startOfFill = toFraction(low, scale) * trackWidth;

  return (
    <View style={styles.slider}>
      <View style={styles.header}>
        <AppText variant="caption" tone="text3">
          {label}
        </AppText>
        <AppText variant="bodyStrong" style={styles.values}>
          {`${formatValue(low)} – ${formatValue(high)}`}
        </AppText>
      </View>
      <View
        style={styles.area}
        onLayout={({ nativeEvent }) => {
          setWidth(nativeEvent.layout.width);
        }}
      >
        <View style={styles.track} />
        <View
          style={[
            styles.track,
            styles.fill,
            {
              start: THUMB / 2 + startOfFill,
              width: toFraction(high, scale) * trackWidth - startOfFill,
            },
          ]}
        />
        {/* When both ends meet at the far side, only the first one can still move. */}
        {low === max ? (
          <>
            <Thumb {...thumb(1)} />
            <Thumb {...thumb(0)} />
          </>
        ) : (
          <>
            <Thumb {...thumb(0)} />
            <Thumb {...thumb(1)} />
          </>
        )}
      </View>
    </View>
  );
};

const OVERHANG = (minTouchTarget - THUMB) / 2;

const useStyles = createStyles(({ color }) => ({
  slider: { gap: space[1] },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  values: { flexShrink: 1 },
  area: { height: minTouchTarget, justifyContent: 'center' },
  track: {
    position: 'absolute',
    start: THUMB / 2,
    end: THUMB / 2,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: color.lineStrong,
  },
  fill: { end: 'auto', backgroundColor: color.accent },
  touch: {
    position: 'absolute',
    marginStart: -OVERHANG,
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.pill,
    borderWidth: 3,
    borderColor: color.accent,
    backgroundColor: color.surface,
  },
}));
