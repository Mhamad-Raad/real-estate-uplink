import { type ComponentRef, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Alert, type ScrollView } from 'react-native';
import { useLocale } from '@/lib/locale';
import { useReduceMotion } from '@/lib/reduce-motion';
import { submitForm, useSubmitForm } from './form-store';
import {
  type Field,
  STEPS,
  firstStepWithProblems,
  stepProblems,
  toRequest,
  type Step,
} from './submission-form';
import { useSendSubmission } from './use-send-submission';
import { useStepBackButton } from './use-step-back-button';

const NO_PROBLEMS: ReadonlySet<Field> = new Set();

/** Asks before the form is thrown away. */
const useStartOver = (onCleared: () => void) => {
  const { t } = useTranslation();
  return () => {
    Alert.alert(t('submit.startOverTitle'), t('submit.startOverBody'), [
      { text: t('actions.cancel'), style: 'cancel' },
      {
        text: t('submit.startOverConfirm'),
        style: 'destructive',
        onPress: () => {
          submitForm.reset();
          onCleared();
        },
      },
    ]);
  };
};

/** Each new step starts at the top, however it was reached; problems are read out. */
const useStepMover = (step: Step) => {
  const { t } = useTranslation();
  const isStill = useReduceMotion();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: !isStill });
  }, [step, isStill]);
  return {
    scrollRef,
    announceProblems: () => {
      AccessibilityInfo.announceForAccessibility(t('submit.errors.check'));
    },
  };
};

/** Moving through the steps, checking each one, sending, and starting over. */
export const useSubmitFlow = () => {
  const locale = useLocale();
  const { draft, step, checked } = useSubmitForm();
  const { scrollRef, announceProblems } = useStepMover(step);
  const sending = useSendSubmission();
  const index = STEPS.indexOf(step);
  const [previous, following] = [STEPS[index - 1], STEPS[index + 1]];
  useStepBackButton(previous);

  const startOver = useStartOver(sending.clearError);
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
      if (stepProblems(step, draft, locale).size > 0) announceProblems();
      else if (following) goTo(following);
    },
    send: () => {
      submitForm.markChecked(STEPS);
      const request = toRequest(draft, locale);
      if (request !== null) {
        sending.send(request);
        return;
      }
      const broken = firstStepWithProblems(draft, locale);
      if (broken !== null) goTo(broken);
      announceProblems();
    },
    startOver,
    isSending: sending.isSending,
    sendError: sending.error,
  };
};
