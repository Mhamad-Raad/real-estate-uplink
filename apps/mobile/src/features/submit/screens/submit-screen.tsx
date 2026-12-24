import { space } from '@uplink/design-tokens';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, useIsOffline } from '@/ui';
import { hasDraftData } from '../draft';
import { FormScroll } from '../form/form-scroll';
import { Notice } from '../form/notice';
import { StepProgress } from '../form/step-progress';
import { STEPS, type Step } from '../submission-form';
import { FinishStep } from '../steps/finish-step';
import { HouseStep } from '../steps/house-step';
import { OwnerStep } from '../steps/owner-step';
import { PriceStep } from '../steps/price-step';
import type { StepProps } from '../steps/step-props';
import { useSubmitFlow } from '../use-submit-flow';

const StepFields = ({ step, ...props }: StepProps & { readonly step: Step }) => {
  switch (step) {
    case 'owner':
      return <OwnerStep {...props} />;
    case 'house':
      return <HouseStep {...props} />;
    case 'price':
      return <PriceStep {...props} />;
    case 'finish':
      return <FinishStep {...props} />;
  }
};

/** List your house: four short steps, each checked by the contract before the next (DESIGN §3.12). */
export const SubmitScreen = () => {
  const { t } = useTranslation();
  const isOffline = useIsOffline();
  const flow = useSubmitFlow();
  const { draft, step, index, sendError, isSending } = flow;
  return (
    <FormScroll title={t('tabs.submit')} scrollRef={flow.scrollRef}>
      <View style={styles.lead}>
        <AppText tone="text2">{t('submit.lead')}</AppText>
        <AppText variant="caption" tone="text3">
          {t('submit.draftKept')}
        </AppText>
      </View>
      {isOffline && <Notice tone="warning" text={t('submit.offline')} />}
      <StepProgress
        current={index + 1}
        total={STEPS.length}
        label={t('submit.progress', {
          current: formatNumber(index + 1),
          total: formatNumber(STEPS.length),
        })}
        title={t(`submit.steps.${step}`)}
      />
      {/* Locked while sending, so the request on its way and its key stay the same. */}
      <View style={[styles.fields, isSending && styles.locked]}>
        <StepFields step={step} draft={draft} problems={flow.problems} />
      </View>
      {sendError !== null && flow.isLast && (
        <Notice tone="danger" text={t(`submit.sendErrors.${sendError}`)} />
      )}
      <View style={styles.actions}>
        {flow.isLast ? (
          <Button
            label={sendError === null ? t('submit.send') : t('actions.retry')}
            isLoading={isSending}
            isDisabled={isOffline}
            onPress={flow.send}
          />
        ) : (
          <Button label={t('submit.next')} onPress={flow.goOn} />
        )}
        {flow.goBack !== null && (
          <Button
            variant="secondary"
            label={t('actions.back')}
            isDisabled={isSending}
            onPress={flow.goBack}
          />
        )}
        {hasDraftData(draft) && (
          <Button
            variant="ghost"
            label={t('submit.startOver')}
            isDisabled={isSending}
            onPress={flow.startOver}
          />
        )}
      </View>
    </FormScroll>
  );
};

const styles = StyleSheet.create({
  lead: { gap: space[2] },
  fields: { gap: space[5] },
  locked: { pointerEvents: 'none' },
  actions: { gap: space[3] },
});
