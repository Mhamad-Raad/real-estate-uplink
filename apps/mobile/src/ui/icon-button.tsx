import { color, minTouchTarget, radius, type ColorToken } from '@uplink/design-tokens';
import { Pressable, StyleSheet, View } from 'react-native';
import { Glass } from './glass';
import { Icon, type IconName } from './icon';

type IconButtonProps = {
  readonly icon: IconName;
  /** What the button does. Screen readers say it, because there is no visible text. */
  readonly label: string;
  readonly onPress: () => void;
  readonly tone?: ColorToken;
  /** Glass is for buttons over photos. */
  readonly surface?: 'glass' | 'solid' | 'none';
  readonly isSelected?: boolean;
};

export const IconButton = ({
  icon,
  label,
  onPress,
  tone = 'text',
  surface = 'solid',
  isSelected,
}: IconButtonProps) => {
  const content = (
    <View style={styles.content}>
      <Icon name={icon} tone={tone} />
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(isSelected !== undefined && { accessibilityState: { selected: isSelected } })}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        surface === 'solid' && styles.solid,
        pressed && styles.pressed,
      ]}
    >
      {surface === 'glass' ? (
        <Glass level="pill" radius={radius.pill}>
          {content}
        </Glass>
      ) : (
        content
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: { borderRadius: radius.pill },
  solid: { backgroundColor: color.surface2 },
  pressed: { opacity: 0.7 },
  content: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
