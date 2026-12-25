import { submissionReferenceSchema } from '@uplink/contracts';
import { radius, space } from '@uplink/design-tokens';
import { formatNumber, isolateLtr } from '@uplink/i18n';
import { setStringAsync } from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText, Button, Card, EmptyState, SuccessState, useToast } from '@/ui';
import { FormScroll } from '../form/form-scroll';

const NEXT_STEPS = ['step1', 'step2', 'step3'] as const;

const Reference = ({ reference }: { readonly reference: string }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const copy = async () => {
    try {
      await setStringAsync(reference);
      toast({ text: t('submit.sent.copied'), tone: 'success' });
    } catch {
      toast({ text: t('submit.sent.copyFailed'), tone: 'error' });
    }
  };
  return (
    <Card>
      <AppText variant="caption" tone="text3">
        {t('submit.sent.reference')}
      </AppText>
      <AppText testID="submission-reference" variant="monoPrice" language="en" selectable>
        {isolateLtr(reference)}
      </AppText>
      <AppText variant="caption" tone="text3">
        {t('submit.sent.referenceHint')}
      </AppText>
      <Button variant="secondary" label={t('submit.sent.copy')} onPress={() => void copy()} />
    </Card>
  );
};

const NextSteps = () => {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <View style={styles.next}>
      <AppText variant="title3" accessibilityRole="header">
        {t('submit.sent.nextTitle')}
      </AppText>
      {NEXT_STEPS.map((key, index) => (
        <View key={key} style={styles.row}>
          <View style={styles.number}>
            <AppText variant="caption" tone="onAccent">
              {formatNumber(index + 1)}
            </AppText>
          </View>
          <AppText tone="text2" style={styles.text}>
            {t(`submit.sent.${key}`)}
          </AppText>
        </View>
      ))}
    </View>
  );
};

/** The house reached us: the reference to keep, and what happens next. */
export const SubmissionSentScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { reference } = useLocalSearchParams<{ reference: string }>();
  const parsed = submissionReferenceSchema.safeParse(reference);
  const goHome = () => {
    router.dismissTo('/');
  };
  return (
    <FormScroll title={t('tabs.submit')} isOverTabs>
      {parsed.success ? (
        <>
          <SuccessState title={t('submit.sentTitle')} body={t('submit.sent.body')} />
          <Reference reference={parsed.data} />
          <NextSteps />
          <View style={plain.actions}>
            <Button label={t('tabs.home')} onPress={goHome} />
            <Button
              variant="secondary"
              label={t('submit.sent.another')}
              onPress={() => {
                router.dismissTo('/submit');
              }}
            />
          </View>
        </>
      ) : (
        <EmptyState
          title={t('submit.sent.unknownTitle')}
          body={t('submit.sent.unknownBody')}
          action={{ label: t('tabs.home'), onPress: goHome }}
        />
      )}
    </FormScroll>
  );
};

const plain = StyleSheet.create({ actions: { gap: space[3] } });

const useStyles = createStyles(({ color }) => ({
  next: { gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  number: {
    width: space[6],
    height: space[6],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: color.accent,
  },
  text: { flex: 1 },
}));
