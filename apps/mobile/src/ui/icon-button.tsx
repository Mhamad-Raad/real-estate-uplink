import { minTouchTarget, radius, type ColorToken } from '@uplink/design-tokens';
import { Pressable, View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { Glass } from './glass';
import { Icon, type IconName } from './icon';
import { LogoGrid } from './logo-grid';

const ICON_SIZE = 20;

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
  /** Waiting for an answer: the logo mark blinks in place of the icon. Still can be pressed. */
  readonly isBusy?: boolean;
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
  isBusy = false,
  testID,
}: IconButtonProps) => {
  const styles = useStyles();
  const content = (
    <View style={styles.content}>
      {isBusy ? <LogoGrid size={ICON_SIZE} isBlinking /> : <Icon name={icon} tone={tone} />}
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(testID !== undefined && { testID })}
      accessibilityState={{
        disabled: isDisabled,
        busy: isBusy,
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
