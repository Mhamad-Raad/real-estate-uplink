import { radius, screenPadding, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useContactActions } from '@/features/contact';
import { createStyles } from '@/lib/theme';
import { AppText, Glass, Icon, type IconName } from '@/ui';

type BarActionProps = {
  readonly label: string;
  readonly icon: IconName;
  readonly onPress: () => void;
  readonly hint?: string;
  readonly isMain?: boolean;
  readonly testID: string;
};

/** Icon over a short word, so three fit side by side in every language and text size. */
const BarAction = ({ label, icon, onPress, hint, isMain = false, testID }: BarActionProps) => {
  const styles = useStyles();
  const tone = isMain ? 'onAccent' : 'text';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(hint !== undefined && { accessibilityHint: hint })}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.action,
        isMain ? styles.main : styles.other,
        pressed && styles.pressed,
      ]}
    >
      <Icon name={icon} tone={tone} />
      <AppText variant="caption" tone={tone} style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
};

type ContactBarProps = {
  readonly code: string;
  readonly onMore: () => void;
  /** The bar's height, so the page can keep its last lines clear of it. */
  readonly onHeight: (height: number) => void;
};

/** Stays at the bottom of the house page: call us, WhatsApp us, or more ways in the sheet. */
export const ContactBar = ({ code, onMore, onHeight }: ContactBarProps) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const actions = useContactActions(code);
  return (
    <View
      style={styles.place}
      onLayout={({ nativeEvent }: LayoutChangeEvent) => {
        onHeight(nativeEvent.layout.height);
      }}
      testID="contact-bar"
    >
      <Glass level="bar" hasText style={[styles.bar, { paddingBottom: insets.bottom + space[3] }]}>
        <BarAction
          label={t('contact.call')}
          icon="call"
          onPress={actions.call}
          isMain
          testID="contact-bar-call"
        />
        <BarAction
          label={t('contact.whatsapp')}
          icon="chat"
          onPress={actions.whatsapp}
          testID="contact-bar-whatsapp"
        />
        <BarAction
          label={t('contact.more')}
          icon="more"
          hint={t('contact.moreHint')}
          onPress={onMore}
          testID="contact-bar-more"
        />
      </Glass>
    </View>
  );
};

const styles = StyleSheet.create({
  place: { position: 'absolute', start: 0, end: 0, bottom: 0 },
  bar: {
    flexDirection: 'row',
    gap: space[2],
    paddingTop: space[3],
    paddingHorizontal: screenPadding,
  },
});

const useStyles = createStyles(({ color }) => ({
  action: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
    paddingHorizontal: space[2],
    paddingVertical: space[2],
    borderRadius: radius.input,
  },
  main: { backgroundColor: color.accent },
  other: { backgroundColor: color.surface2, borderWidth: 1, borderColor: color.lineStrong },
  pressed: { opacity: 0.7 },
  label: { textAlign: 'center' },
}));
