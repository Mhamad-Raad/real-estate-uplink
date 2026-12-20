import { minTouchTarget, radius, space, spring } from '@uplink/design-tokens';
import { useEffect, useState } from 'react';
import { I18nManager, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptics } from '@/lib/haptics';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';

type SegmentedControlProps<Value extends string> = {
  readonly label: string;
  readonly options: readonly { readonly value: Value; readonly label: string }[];
  readonly value: Value;
  readonly onChange: (value: Value) => void;
};

const INSET = space[1];
const FORWARD = I18nManager.isRTL ? -1 : 1;

export const SegmentedControl = <Value extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<Value>) => {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const index = options.findIndex((option) => option.value === value);
  const segment = (width - INSET * 2) / options.length;

  const position = useSharedValue(index);
  useEffect(() => {
    position.set(withSpring(index, spring));
  }, [index, position]);
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() * segment * FORWARD }],
  }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={({ nativeEvent }) => {
        setWidth(nativeEvent.layout.width);
      }}
      style={styles.track}
    >
      {width > 0 && index >= 0 && (
        <Animated.View style={[styles.thumb, { width: segment }, thumb]} />
      )}
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            onPress={() => {
              if (isSelected) return;
              haptics.selection();
              onChange(option.value);
            }}
            style={styles.segment}
          >
            <AppText
              variant="caption"
              tone={isSelected ? 'onAccent' : 'text2'}
              style={styles.label}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  track: {
    flexDirection: 'row',
    padding: INSET,
    borderRadius: radius.input,
    backgroundColor: color.surface2,
  },
  thumb: {
    position: 'absolute',
    top: INSET,
    bottom: INSET,
    start: INSET,
    borderRadius: radius.input - INSET,
    backgroundColor: color.accent,
  },
  segment: {
    flex: 1,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[1],
  },
  label: { textAlign: 'center' },
}));
