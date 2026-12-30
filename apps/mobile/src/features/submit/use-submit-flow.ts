import { useTranslation } from 'react-i18next';
import { Alert, Keyboard } from 'react-native';
import { useLocale } from '@/lib/locale';
import { hasDraftData } from './draft';
import { submitForm, useSubmitForm } from './form-store';
import {
  type Field,
  STEPS,
  firstStepWithProblems,
  stepProblems,
  toRequest,
} from './submission-form';
import { useSendSubmission } from './use-send-submission';
import { useStepBackButton } from './use-step-back-button';
import { useStepMover } from './use-step-mover';

const NO_PROBLEMS: ReadonlySet<Field> = new Set();

/** Asks before the form is thrown away. */
const useStartOver = () => {
  const { t } = useTranslation();
  return () => {
    Alert.alert(t('submit.startOverTitle'), t('submit.startOverBody'), [
      { text: t('actions.cancel'), style: 'cancel' },
      {
        text: t('submit.startOverConfirm'),
        style: 'destructive',
        onPress: submitForm.reset,
      },
    ]);
  };
};

/** Moving through the steps, checking each one, sending, and starting over. */
export const useSubmitFlow = () => {
  const locale = useLocale();
  const { t } = useTranslation();
  const { draft, step, checked, isAreaRefused } = useSubmitForm();
  const { scrollRef, showProblems } = useStepMover(
    step,
    hasDraftData(draft),
    step === 'house' && isAreaRefused ? t('submit.errors.areaRefused') : null,
  );
  const sending = useSendSubmission(draft);
  const index = STEPS.indexOf(step);
  const [previous, following] = [STEPS[index - 1], STEPS[index + 1]];
  useStepBackButton(previous, sending.isSending);

  const startOver = useStartOver();
  const goTo = submitForm.goTo;

  return {
    scrollRef,
    draft,
    step,
    index,
    problems: checked.has(step) ? stepProblems(step, draft, locale) : NO_PROBLEMS,
    isLast: following === undefined,
    goBack:
      previous === undefined
        ? null
        : () => {
            goTo(previous);
          },
    goOn: () => {
      submitForm.markChecked([step]);
      if (stepProblems(step, draft, locale).size > 0) showProblems();
      else if (following) goTo(following);
    },
    send: () => {
      submitForm.markChecked(STEPS);
      const request = toRequest(draft, locale);
      if (request !== null) {
        // A field still open could change the form under a send that is on its way.
        Keyboard.dismiss();
        sending.send(request);
        return;
      }
      const broken = firstStepWithProblems(draft, locale);
      if (broken !== null) goTo(broken);
      showProblems();
    },
    startOver,
    isSending: sending.isSending,
    sendError: sending.error,
  };
};
