import { SUBMISSION_LIMITS } from '@uplink/contracts';
import { space } from '@uplink/design-tokens';
import { formatNumber, isolateLtr } from '@uplink/i18n';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, TextField } from '@/ui';
import { ConsentCheck } from '../form/consent-check';
import { submitForm } from '../form-store';
import type { StepProps } from './step-props';

export const FinishStep = ({ draft, problems }: StepProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const max = SUBMISSION_LIMITS.notes;
  return (
    <>
      <View style={styles.notes}>
        <TextField
          testID="submit-notes"
          label={t('submit.fields.optional', { label: t('submit.fields.notes') })}
          placeholder={t('submit.fields.notesPlaceholder')}
          value={draft.notes}
          onChangeText={(notes) => {
            submitForm.editDraft({ notes });
          }}
          multiline
          maxLength={max}
          error={
            problems.has('notes') ? t('submit.errors.notes', { max: formatNumber(max) }) : undefined
          }
        />
        <AppText variant="caption" tone="text4" style={styles.count}>
          {isolateLtr(`${formatNumber(draft.notes.length)}/${formatNumber(max)}`)}
        </AppText>
      </View>
      <ConsentCheck
        label={t('submit.fields.consent')}
        isChecked={draft.consent}
        onChange={(consent) => {
          submitForm.editDraft({ consent });
        }}
        error={problems.has('consent') ? t('submit.errors.consent') : undefined}
      />
      <View style={styles.links}>
        <Button
          variant="ghost"
          label={t('settings.privacy')}
          onPress={() => {
            router.push('/privacy');
          }}
        />
        <Button
          variant="ghost"
          label={t('settings.terms')}
          onPress={() => {
            router.push('/terms');
          }}
        />
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  notes: { gap: space[1] },
  count: { alignSelf: 'flex-end' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
