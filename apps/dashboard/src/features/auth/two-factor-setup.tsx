'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { TwoFactorSetupResponse } from '@uplink/contracts';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useStaffAuth } from '@/lib/staff-auth';
import { Button, Field, Input } from '@/ui';
import { BackToSignIn } from './auth-links';
import {
  type AuthProblem,
  describeProblem,
  endsTheStep,
  isTwoFactorAlreadyOn,
  noticeProblem,
} from './auth-problems';
import { CodeField } from './code-field';
import { useFieldError } from './field-error';
import { FormAlert } from './form-alert';
import { QrCode } from './qr-code';
import {
  type CodeForm,
  codeFormSchema,
  type ConfirmPasswordForm,
  confirmPasswordFormSchema,
  fieldErrorKey,
} from './sign-in-forms';

/** The page to open once two-factor is on; the overview when there is none. */
type ReturnTo = { readonly returnTo?: Route | undefined };

/**
 * Turning on two-factor, which owners and admins must do before anything else: the password
 * again, then the app's secret (QR code or key) and the backup codes, then a first code.
 */
export const TwoFactorSetup = ({ returnTo }: ReturnTo) => {
  const [setup, setSetup] = useState<TwoFactorSetupResponse>();
  return setup === undefined ? (
    <ConfirmPassword onStarted={setSetup} returnTo={returnTo} />
  ) : (
    <ScanAndConfirm setup={setup} returnTo={returnTo} />
  );
};

const useProblemWords = () =>
  useTranslation('translation', { keyPrefix: 'dashboardAuth.errors' }).t;

const ConfirmPassword = ({
  onStarted,
  returnTo,
}: ReturnTo & {
  readonly onStarted: (setup: TwoFactorSetupResponse) => void;
}) => {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const errorWords = useProblemWords();
  const auth = useStaffAuth();
  const router = useRouter();
  const [problem, setProblem] = useState<AuthProblem>();
  const { register, handleSubmit, formState, resetField, setFocus } = useForm<ConfirmPasswordForm>({
    resolver: zodResolver(confirmPasswordFormSchema),
    defaultValues: { password: '' },
  });
  const passwordError = fieldErrorKey(formState.errors.password?.message, 'passwordMissing');
  const submit = handleSubmit(async ({ password }) => {
    setProblem(undefined);
    try {
      onStarted(await auth.startTwoFactor(password));
    } catch (error) {
      if (isTwoFactorAlreadyOn(error)) {
        router.push(returnTo ?? '/overview');
        return;
      }
      setProblem(noticeProblem(error));
      resetField('password');
      setFocus('password');
    }
  });
  if (problem !== undefined && endsTheStep(problem)) {
    return (
      <div className="flex flex-col gap-5">
        <FormAlert message={describeProblem(problem, errorWords, 'tryAgain')} />
        <BackToSignIn returnTo={returnTo} />
      </div>
    );
  }
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <FormAlert message={problem && describeProblem(problem, errorWords, 'tryAgain')} />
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
            autoFocus
          />
        )}
      </Field>
      <Button type="submit" isLoading={formState.isSubmitting}>
        {t('dashboardAuth.setup.start')}
      </Button>
    </form>
  );
};

/**
 * Focus moves to the first heading, not the code field below, so a screen reader starts at the QR
 * code and the backup codes instead of skipping past them.
 */
const ScanAndConfirm = ({
  setup,
  returnTo,
}: ReturnTo & { readonly setup: TwoFactorSetupResponse }) => {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 ref={heading} tabIndex={-1} className="text-title-3 outline-none">
          {t('dashboardAuth.setup.scan')}
        </h2>
        <QrCode value={setup.totpUri} label={t('dashboardAuth.setup.qr')} />
        <p className="text-caption text-text-3">{t('dashboardAuth.setup.manualKey')}</p>
        <code
          dir="ltr"
          className="rounded-input bg-surface-2 px-4 py-3 text-center font-mono text-body break-all select-all"
        >
          {setup.manualKey}
        </code>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-title-3">{t('dashboardAuth.setup.backupTitle')}</h2>
        <p className="text-body text-text-3">{t('dashboardAuth.setup.backupIntro')}</p>
        <ul dir="ltr" className="grid grid-cols-2 gap-2 font-mono text-body">
          {setup.backupCodes.map((code) => (
            <li key={code} className="rounded-input bg-surface-2 px-3 py-2 text-center select-all">
              {code}
            </li>
          ))}
        </ul>
      </section>
      <FirstCode returnTo={returnTo} />
    </div>
  );
};

const FirstCode = ({ returnTo }: ReturnTo) => {
  const { t } = useTranslation();
  const errorWords = useProblemWords();
  const auth = useStaffAuth();
  const router = useRouter();
  const [problem, setProblem] = useState<AuthProblem>();
  const [isLeaving, setIsLeaving] = useState(false);
  const { register, handleSubmit, formState, resetField, setFocus } = useForm<CodeForm>({
    resolver: zodResolver(codeFormSchema),
    defaultValues: { code: '' },
  });
  const submit = handleSubmit(async ({ code }) => {
    setProblem(undefined);
    const leave = () => {
      setIsLeaving(true);
      router.push(returnTo ?? '/overview');
    };
    try {
      await auth.confirmTwoFactor({ code });
      leave();
    } catch (error) {
      if (isTwoFactorAlreadyOn(error)) {
        leave();
        return;
      }
      const found = noticeProblem(error);
      setProblem(found);
      resetField('code');
      if (!endsTheStep(found)) setFocus('code');
    }
  });
  if (problem !== undefined && endsTheStep(problem)) {
    return (
      <div className="flex flex-col gap-5">
        <FormAlert message={describeProblem(problem, errorWords, 'tryAgain')} />
        <BackToSignIn returnTo={returnTo} />
      </div>
    );
  }
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <p className="text-body">{t('dashboardAuth.setup.confirmIntro')}</p>
      <FormAlert message={problem && describeProblem(problem, errorWords, 'tryAgain')} />
      <CodeField
        field={register('code')}
        error={fieldErrorKey(formState.errors.code?.message, 'codeInvalid')}
        autoFocus={false}
      />
      <Button type="submit" isLoading={formState.isSubmitting || isLeaving}>
        {t('dashboardAuth.setup.confirm')}
      </Button>
    </form>
  );
};
