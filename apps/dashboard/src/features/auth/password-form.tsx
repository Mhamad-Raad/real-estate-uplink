'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { loadPage } from '@/lib/load-page';
import { pageAfterSignIn, signInPath } from '@/lib/sign-in-path';
import { useStaffAuth } from '@/lib/staff-auth';
import { Button, Field, Input } from '@/ui';
import { ForgotLink } from './auth-links';
import { type AuthProblem, describeProblem, noticeProblem } from './auth-problems';
import { useFieldError } from './field-error';
import { FormAlert } from './form-alert';
import { fieldErrorKey, type PasswordForm, passwordFormSchema } from './sign-in-forms';

/** Step one: email and password. Right details lead to the code step, or straight in. */
export const PasswordStep = ({ returnTo }: { readonly returnTo?: Route | undefined }) => {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const { t: errorWords } = useTranslation('translation', { keyPrefix: 'dashboardAuth.errors' });
  const router = useRouter();
  const auth = useStaffAuth();
  const [problem, setProblem] = useState<AuthProblem>();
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
      const result = await auth.signIn(details);
      setIsLeaving(true);
      // Signed in: a fresh load, so nothing the last member had open is left for this one.
      if (result.status === 'signedIn') loadPage(pageAfterSignIn(result.session, returnTo));
      else router.push(signInPath(returnTo, '/login/code'));
    } catch (error) {
      setProblem(noticeProblem(error));
      resetField('password');
      setFocus('password');
    }
  });

  const emailError = fieldErrorKey(errors.email?.message, 'emailInvalid');
  const passwordError = fieldErrorKey(errors.password?.message, 'passwordMissing');

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <FormAlert message={problem && describeProblem(problem, errorWords)} />
      <Field
        label={t('dashboardAuth.email')}
        {...(emailError !== undefined && { error: fieldError(emailError) })}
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
        {...(passwordError !== undefined && { error: fieldError(passwordError) })}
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
      <ForgotLink />
    </form>
  );
};
