import { formatNumber } from '@uplink/i18n';
import { type ComponentRef, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, type ScrollView } from 'react-native';
import { useReduceMotion } from '@/lib/reduce-motion';
import { STEPS, type Step } from './submission-form';

/**
 * Each new step starts at the top, however it was reached, and screen readers hear which step it
 * is, with the `reason` when the app moved there by itself. Problems scroll back up too, where the
 * marked fields begin, and are read out.
 */
export const useStepMover = (step: Step, isFilled: boolean, reason: string | null) => {
  const { t } = useTranslation();
  const isStill = useReduceMotion();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const shownStep = useRef(step);
  const toTop = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: !isStill });
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: !isStill });
  }, [step, isStill]);

  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    // An emptied form (sent or cleared) goes back to the first step without a word.
    if (!isFilled) return;
    const progress = t('submit.progress', {
      current: formatNumber(STEPS.indexOf(step) + 1),
      total: formatNumber(STEPS.length),
    });
    const parts = [progress, t(`submit.steps.${step}`), ...(reason === null ? [] : [reason])];
    AccessibilityInfo.announceForAccessibility(parts.join('. '));
  }, [step, t, isFilled, reason]);

  return {
    scrollRef,
    showProblems: () => {
      toTop();
      AccessibilityInfo.announceForAccessibility(t('submit.errors.check'));
    },
  };
};
