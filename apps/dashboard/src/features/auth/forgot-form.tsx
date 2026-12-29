'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useStaffAuth } from '@/lib/staff-auth';
import { Button, Field, Input } from '@/ui';
import { BackToSignIn } from './auth-links';
import { type AuthProblem, describeProblem, noticeProblem } from './auth-problems';
import { useFieldError } from './field-error';
import { FormAlert } from './form-alert';
import { type EmailForm, emailFormSchema, fieldErrorKey } from './sign-in-forms';

/**
 * Asks for a password link. The answer is the same whether or not the email is a member's, so the
 * page never tells a stranger who works here.
 */
export const ForgotStep = () => {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const { t: errorWords } = useTranslation('translation', { keyPrefix: 'dashboardAuth.errors' });
  const auth = useStaffAuth();
  const [problem, setProblem] = useState<AuthProblem>();
  const [isSent, setIsSent] = useState(false);
  const { register, handleSubmit, formState } = useForm<EmailForm>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: { email: '' },
  });
  const emailError = fieldErrorKey(formState.errors.email?.message, 'emailInvalid');
  const submit = handleSubmit(async ({ email }) => {
    setProblem(undefined);
    try {
      await auth.requestPasswordReset({ email });
      setIsSent(true);
    } catch (error) {
      setProblem(noticeProblem(error));
    }
  });
  if (isSent) {
    return (
      <div className="flex flex-col gap-5">
        <p role="status" className="rounded-input bg-surface-2 px-4 py-3 text-body">
          {t('dashboardAuth.forgotPage.sent')}
        </p>
        <BackToSignIn />
      </div>
    );
  }
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <FormAlert message={problem && describeProblem(problem, errorWords, 'tryAgain')} />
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
      <Button type="submit" isLoading={formState.isSubmitting}>
        {t('dashboardAuth.forgotPage.send')}
      </Button>
      <BackToSignIn />
    </form>
  );
};
