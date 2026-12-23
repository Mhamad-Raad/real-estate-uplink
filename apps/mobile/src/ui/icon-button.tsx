import { minTouchTarget, radius, type ColorToken } from '@uplink/design-tokens';
import { Pressable, View } from 'react-native';
import { createStyles } from '@/lib/theme';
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
  readonly isDisabled?: boolean;
  readonly testID?: string;
};

export const IconButton = ({
  icon,
  label,
  onPress,
  tone = 'text',
  surface = 'solid',
  isSelected,
  isDisabled = false,
  testID,
}: IconButtonProps) => {
  const styles = useStyles();
  const content = (
    <View style={styles.content}>
      <Icon name={icon} tone={tone} />
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(testID !== undefined && { testID })}
      accessibilityState={{
        disabled: isDisabled,
        ...(isSelected !== undefined && { selected: isSelected }),
      }}
      disabled={isDisabled}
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

const useStyles = createStyles(({ color }) => ({
  button: { borderRadius: radius.pill },
  solid: { backgroundColor: color.surface2 },
  pressed: { opacity: 0.7 },
  content: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
