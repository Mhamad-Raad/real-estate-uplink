'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useStaffAuth } from '@/lib/staff-auth';
import { Button, Field, Input } from '@/ui';
import { BackToSignIn, ForgotLink } from './auth-links';
import { type AuthProblem, describeProblem, noticeProblem } from './auth-problems';
import { useFieldError } from './field-error';
import { FormAlert } from './form-alert';
import { useResetToken } from './reset-token';
import { fieldErrorKey, type NewPasswordForm, newPasswordFormSchema } from './sign-in-forms';

/** The page of an invite or reset link: a new password, then on to sign in. */
export const NewPasswordStep = () => {
  const { t } = useTranslation();
  const token = useResetToken();
  if (token === undefined) return null;
  if (token === 'missing' || token === 'invalid') {
    return (
      <div className="flex flex-col gap-5">
        <FormAlert
          message={t(`dashboardAuth.errors.${token === 'missing' ? 'noToken' : 'tokenInvalid'}`)}
        />
        <ForgotLink />
      </div>
    );
  }
  return <NewPasswordEntry token={token} />;
};

const NewPasswordEntry = ({ token }: { readonly token: string }) => {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const { t: errorWords } = useTranslation('translation', { keyPrefix: 'dashboardAuth.errors' });
  const auth = useStaffAuth();
  const [problem, setProblem] = useState<AuthProblem>();
  const [isSaved, setIsSaved] = useState(false);
  const { register, handleSubmit, formState } = useForm<NewPasswordForm>({
    resolver: zodResolver(newPasswordFormSchema),
    defaultValues: { password: '', repeat: '' },
  });
  const { errors, isSubmitting } = formState;
  const passwordError = fieldErrorKey(errors.password?.message, 'passwordShort');
  const repeatError = fieldErrorKey(errors.repeat?.message, 'passwordsDiffer');
  const submit = handleSubmit(async ({ password }) => {
    setProblem(undefined);
    try {
      await auth.resetPassword({ token, newPassword: password });
      setIsSaved(true);
    } catch (error) {
      setProblem(noticeProblem(error));
    }
  });
  if (isSaved || problem?.kind === 'tokenInvalid') {
    return (
      <div className="flex flex-col gap-5">
        {isSaved ? (
          <p role="status" className="rounded-input bg-surface-2 px-4 py-3 text-body">
            {t('dashboardAuth.newPassword.saved')}
          </p>
        ) : (
          <FormAlert message={t('dashboardAuth.errors.tokenInvalid')} />
        )}
        {isSaved ? <BackToSignIn label="toSignIn" /> : <ForgotLink />}
      </div>
    );
  }
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <FormAlert message={problem && describeProblem(problem, errorWords, 'tryAgain')} />
      <Field
        label={t('dashboardAuth.newPassword.password')}
        {...(passwordError !== undefined && { error: fieldError(passwordError) })}
      >
        {(control) => (
          <Input
            {...control}
            {...register('password')}
            type="password"
            dir="ltr"
            autoComplete="new-password"
            autoFocus
          />
        )}
      </Field>
      <Field
        label={t('dashboardAuth.newPassword.repeat')}
        {...(repeatError !== undefined && { error: fieldError(repeatError) })}
      >
        {(control) => (
          <Input
            {...control}
            {...register('repeat')}
            type="password"
            dir="ltr"
            autoComplete="new-password"
          />
        )}
      </Field>
      <Button type="submit" isLoading={isSubmitting}>
        {t('dashboardAuth.newPassword.save')}
      </Button>
    </form>
  );
};
