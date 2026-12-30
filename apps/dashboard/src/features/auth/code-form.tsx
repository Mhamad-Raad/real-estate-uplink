'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { TwoFactorVerifyRequest } from '@uplink/contracts';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { pageAfterSignIn } from '@/lib/sign-in-path';
import { useStaffAuth } from '@/lib/staff-auth';
import { Button, Field, Input } from '@/ui';
import { BackToSignIn } from './auth-links';
import { type AuthProblem, describeProblem, endsTheStep, noticeProblem } from './auth-problems';
import { CodeField } from './code-field';
import { useFieldError } from './field-error';
import { FormAlert } from './form-alert';
import {
  type BackupForm,
  backupFormSchema,
  cleanBackupCode,
  type CodeForm,
  codeFormSchema,
  fieldErrorKey,
} from './sign-in-forms';

type Verify = (request: TwoFactorVerifyRequest) => Promise<AuthProblem | undefined>;
type EntryProps = { readonly verify: Verify; readonly isLeaving: boolean };

/** Sends the code; the right one signs in and opens the dashboard. */
const useVerify = (returnTo: Route | undefined) => {
  const auth = useStaffAuth();
  const router = useRouter();
  const [problem, setProblem] = useState<AuthProblem>();
  // Keeps the loader on while the dashboard opens, so a second press sends nothing.
  const [isLeaving, setIsLeaving] = useState(false);
  const verify: Verify = async (request) => {
    setProblem(undefined);
    try {
      const { session } = await auth.verifyTwoFactor(request);
      setIsLeaving(true);
      router.push(pageAfterSignIn(session, returnTo));
      return undefined;
    } catch (error) {
      const found = noticeProblem(error);
      setProblem(found);
      return found;
    }
  };
  return { problem, isLeaving, verify };
};

/**
 * Step two: the six-digit code, or one of the backup codes for a lost phone. The step lives in a
 * cookie from step one, so without it the API answers that the step is over.
 */
export const CodeStep = ({ returnTo }: { readonly returnTo?: Route | undefined }) => {
  const { t } = useTranslation();
  const { t: errorWords } = useTranslation('translation', { keyPrefix: 'dashboardAuth.errors' });
  const [method, setMethod] = useState<TwoFactorVerifyRequest['method']>('totp');
  const { problem, isLeaving, verify } = useVerify(returnTo);
  const isOver = problem !== undefined && endsTheStep(problem);
  return (
    <div className="flex flex-col gap-5">
      <FormAlert message={problem && describeProblem(problem, errorWords)} />
      {!isOver &&
        (method === 'totp' ? (
          <TotpEntry verify={verify} isLeaving={isLeaving} />
        ) : (
          <BackupEntry verify={verify} isLeaving={isLeaving} />
        ))}
      {!isOver && (
        <Button
          variant="ghost"
          onClick={() => {
            setMethod(method === 'totp' ? 'backup' : 'totp');
          }}
        >
          {method === 'totp' ? t('dashboardAuth.useBackup') : t('dashboardAuth.useApp')}
        </Button>
      )}
      <BackToSignIn returnTo={returnTo} />
    </div>
  );
};

const TotpEntry = ({ verify, isLeaving }: EntryProps) => {
  const { t } = useTranslation();
  const { register, handleSubmit, formState, resetField, setFocus } = useForm<CodeForm>({
    resolver: zodResolver(codeFormSchema),
    defaultValues: { code: '' },
  });
  const submit = handleSubmit(async ({ code }) => {
    const problem = await verify({ method: 'totp', code });
    if (problem === undefined) return;
    resetField('code');
    if (!endsTheStep(problem)) setFocus('code');
  });
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <CodeField
        field={register('code')}
        error={fieldErrorKey(formState.errors.code?.message, 'codeInvalid')}
      />
      <Button type="submit" isLoading={formState.isSubmitting || isLeaving}>
        {t('dashboardAuth.signIn')}
      </Button>
    </form>
  );
};

const BackupEntry = ({ verify, isLeaving }: EntryProps) => {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const { register, handleSubmit, formState, resetField, setFocus } = useForm<BackupForm>({
    resolver: zodResolver(backupFormSchema),
    defaultValues: { code: '' },
  });
  const field = register('code');
  const error = fieldErrorKey(formState.errors.code?.message, 'backupInvalid');
  const submit = handleSubmit(async ({ code }) => {
    const problem = await verify({ method: 'backup', code });
    if (problem === undefined) return;
    resetField('code');
    if (!endsTheStep(problem)) setFocus('code');
  });
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <p className="text-body text-text-3">{t('dashboardAuth.backupIntro')}</p>
      <Field
        label={t('dashboardAuth.backupCode')}
        {...(error !== undefined && { error: fieldError(error) })}
      >
        {(props) => (
          <Input
            {...props}
            {...field}
            onChange={(event) => {
              event.target.value = cleanBackupCode(event.target.value);
              void field.onChange(event);
            }}
            dir="ltr"
            autoComplete="one-time-code"
            spellCheck={false}
            autoCapitalize="characters"
            maxLength={32}
            autoFocus
            className="text-center font-mono text-title-2 tracking-[0.15em]"
          />
        )}
      </Field>
      <Button type="submit" isLoading={formState.isSubmitting || isLeaving}>
        {t('dashboardAuth.signIn')}
      </Button>
    </form>
  );
};
