import { listingCodeSchema } from '@uplink/contracts';
import { space } from '@uplink/design-tokens';
import { isolateLtr } from '@uplink/i18n';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { leave } from '@/lib/leave';
import { AppText, Button, KeyboardRoom, OfflineBanner, Sheet } from '@/ui';
import { CallbackForm } from '../callback-form';
import { useContactActions } from '../use-contact-actions';

/** A house code from the link, or none when the sheet was opened from Settings or a bad link. */
const houseCode = (value: string | undefined) => {
  const parsed = listingCodeSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

const DirectButtons = ({ code }: { readonly code: string | undefined }) => {
  const { t } = useTranslation();
  const actions = useContactActions(code, 'inline');
  if (actions.isFailed) {
    return (
      <View style={styles.group}>
        <AppText tone="danger" accessibilityRole="alert">
          {t('contact.notReady')}
        </AppText>
        <Button variant="secondary" label={t('actions.retry')} onPress={actions.retry} />
      </View>
    );
  }
  return (
    <View style={styles.group}>
      <Button
        label={t('contact.callUs')}
        icon="call"
        onPress={actions.call}
        isLoading={actions.isLoading}
      />
      <Button
        variant="secondary"
        label={t('contact.whatsappUs')}
        icon="chat"
        onPress={actions.whatsapp}
        isLoading={actions.isLoading}
      />
      {actions.problem !== null && (
        <AppText tone="danger" accessibilityRole="alert" testID="contact-problem">
          {actions.problem}
        </AppText>
      )}
    </View>
  );
};

/** Call, WhatsApp and, for a house, a call-back request. Only our numbers, never the owner's. */
export const ContactSheet = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const code = houseCode(useLocalSearchParams<{ code?: string }>().code);
  return (
    <KeyboardRoom>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.scroll}
        testID="contact-sheet"
      >
        <Sheet title={t('contact.title')}>
          <OfflineBanner />
          <AppText tone="text2">
            {code === undefined
              ? t('contact.general')
              : t('contact.aboutHouse', { code: isolateLtr(code) })}
          </AppText>
          <DirectButtons code={code} />
          {code !== undefined && (
            <CallbackForm
              code={code}
              onDone={() => {
                leave(router, '/');
              }}
            />
          )}
        </Sheet>
      </ScrollView>
    </KeyboardRoom>
  );
};

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  group: { gap: space[3] },
});
