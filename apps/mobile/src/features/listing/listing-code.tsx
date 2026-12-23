import { minTouchTarget, radius, space } from '@uplink/design-tokens';
import { isolateLtr } from '@uplink/i18n';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { haptics } from '@/lib/haptics';
import { createStyles } from '@/lib/theme';
import { AppText, Icon, useToast } from '@/ui';

/** The code people say on the phone, as in UPL-0001. Always left to right; a tap copies it. */
export const ListingCode = ({ code }: { readonly code: string }) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const toast = useToast();
  const copy = () => {
    haptics.selection();
    Clipboard.setStringAsync(code).then(
      () => {
        toast({ text: t('listing.codeCopied'), tone: 'success' });
      },
      () => {
        toast({ text: t('listing.copyFailed'), tone: 'error' });
      },
    );
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('listing.code', { code })}
      accessibilityHint={t('listing.copyCodeHint')}
      onPress={copy}
      testID="listing-code"
      style={({ pressed }) => [styles.code, pressed && styles.pressed]}
    >
      <AppText variant="monoLabel" tone="text2" language="en">
        {isolateLtr(code)}
      </AppText>
      <Icon name="copy" size={16} tone="text3" />
    </Pressable>
  );
};

const useStyles = createStyles(({ color }) => ({
  code: {
    alignSelf: 'flex-start',
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[3],
    borderRadius: radius.chip,
    backgroundColor: color.surface2,
  },
  pressed: { opacity: 0.7 },
}));
