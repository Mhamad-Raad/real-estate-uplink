'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Button, Field, Input } from '@/ui';
import { FormAlert } from './form-alert';
import { minutesUntil, type PasswordProblem } from './sign-in-problems';
import { fieldErrorKey, type PasswordForm, passwordFormSchema } from './sign-in-forms';
import { useSignIn } from './sign-in-context';

/** The sign-in errors; scoped, as a `count` call on every dashboard word is too large to type-check. */
type ErrorWords = TFunction<'translation', 'dashboardAuth.errors'>;

/** Step one: email and password. Right details lead to the code step. */
export const PasswordStep = () => {
  const { t } = useTranslation();
  const { t: errorWords } = useTranslation('translation', { keyPrefix: 'dashboardAuth.errors' });
  const router = useRouter();
  const { port, setChallengeId } = useSignIn();
  const [problem, setProblem] = useState<PasswordProblem>();
  // Keeps the loader on while the next step opens, so a second press sends nothing.
  const [isLeaving, setIsLeaving] = useState(false);
  const { register, handleSubmit, formState, resetField, setFocus } = useForm<PasswordForm>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async (details) => {
    setProblem(undefined);
    try {
      const result = await port.signInWithPassword(details);
      if (result.kind === 'code_needed') {
        setIsLeaving(true);
        setChallengeId(result.challengeId);
        router.push('/login/code');
        return;
      }
      setProblem(result);
      resetField('password');
      setFocus('password');
    } catch (error) {
      reportError(error);
      setProblem({ kind: 'failed' });
    }
  });

  const emailError = fieldErrorKey(errors.email?.message, 'emailInvalid');
  const passwordError = fieldErrorKey(errors.password?.message, 'passwordMissing');

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <FormAlert message={problem && describePasswordProblem(problem, errorWords)} />
      <Field
        label={t('dashboardAuth.email')}
        {...(emailError && { error: t(`dashboardAuth.errors.${emailError}`) })}
      >
        {(control) => (
          <Input
            {...control}
            {...register('email')}
            type="email"
            dir="ltr"
            autoComplete="username"
            spellCheck={false}
            autoFocus
          />
        )}
      </Field>
      <Field
        label={t('dashboardAuth.password')}
        {...(passwordError && { error: t(`dashboardAuth.errors.${passwordError}`) })}
      >
        {(control) => (
          <Input
            {...control}
            {...register('password')}
            type="password"
            dir="ltr"
            autoComplete="current-password"
          />
        )}
      </Field>
      <Button type="submit" isLoading={isSubmitting || isLeaving}>
        {t('dashboardAuth.next')}
      </Button>
    </form>
  );
};

const describePasswordProblem = (problem: PasswordProblem, t: ErrorWords) => {
  switch (problem.kind) {
    case 'wrong_details':
      return t('wrongDetails', { count: problem.triesLeft });
    case 'locked':
      return t('locked', { count: minutesUntil(problem.until, new Date()) });
    case 'failed':
      return t('failed');
  }
};
