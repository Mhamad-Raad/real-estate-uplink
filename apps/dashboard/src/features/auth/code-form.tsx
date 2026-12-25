'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Button, buttonStyles, Field, Input } from '@/ui';
import { FormAlert } from './form-alert';
import { useSignIn } from './sign-in-context';
import {
  CODE_LENGTH,
  cleanCode,
  type CodeForm,
  codeFormSchema,
  fieldErrorKey,
} from './sign-in-forms';
import { type CodeProblem, endsTheCodeStep } from './sign-in-problems';

/** The sign-in errors; scoped, as a `count` call on every dashboard word is too large to type-check. */
type ErrorWords = TFunction<'translation', 'dashboardAuth.errors'>;

/** Step two: the six-digit code. Without a challenge from step one it only offers the way back. */
export const CodeStep = () => {
  const { t } = useTranslation();
  const { challengeId } = useSignIn();
  if (challengeId === undefined) {
    return (
      <div className="flex flex-col gap-5">
        <FormAlert message={t('dashboardAuth.errors.noChallenge')} />
        <BackLink />
      </div>
    );
  }
  return <CodeEntry challengeId={challengeId} />;
};

const BackLink = () => {
  const { t } = useTranslation();
  return (
    <Link href="/login" className={buttonStyles({ variant: 'secondary' })}>
      {t('dashboardAuth.back')}
    </Link>
  );
};

const CodeEntry = ({ challengeId }: { readonly challengeId: string }) => {
  const { t } = useTranslation();
  const { t: errorWords } = useTranslation('translation', { keyPrefix: 'dashboardAuth.errors' });
  const router = useRouter();
  const { port } = useSignIn();
  const [problem, setProblem] = useState<CodeProblem>();
  const [isLeaving, setIsLeaving] = useState(false);
  const { register, handleSubmit, formState, resetField, setFocus } = useForm<CodeForm>({
    resolver: zodResolver(codeFormSchema),
    defaultValues: { code: '' },
  });
  const codeField = register('code');
  const isOver = problem !== undefined && endsTheCodeStep(problem);

  const submit = handleSubmit(async ({ code }) => {
    setProblem(undefined);
    try {
      const result = await port.verifyCode({ challengeId, code });
      if (result.kind === 'signed_in') {
        // The challenge goes with the sign-in pages; clearing it here would flash the way back.
        setIsLeaving(true);
        router.push('/overview');
        return;
      }
      setProblem(result);
      resetField('code');
      if (!endsTheCodeStep(result)) setFocus('code');
    } catch (error) {
      reportError(error);
      setProblem({ kind: 'failed' });
    }
  });

  const codeError = fieldErrorKey(formState.errors.code?.message, 'codeInvalid');

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
      <FormAlert message={problem && describeCodeProblem(problem, errorWords)} />
      {!isOver && (
        <>
          <Field
            label={t('dashboardAuth.code')}
            {...(codeError && { error: t(`dashboardAuth.errors.${codeError}`) })}
          >
            {(props) => (
              <Input
                {...props}
                {...codeField}
                onChange={(event) => {
                  // Arabic-Indic and Persian digits become 0–9 as they are typed or pasted.
                  event.target.value = cleanCode(event.target.value);
                  void codeField.onChange(event);
                }}
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                // Room for pasted spaces and dashes, which the field drops.
                maxLength={CODE_LENGTH * 3}
                autoFocus
                className="text-center font-mono text-title-2 tracking-[0.3em]"
              />
            )}
          </Field>
          <Button type="submit" isLoading={formState.isSubmitting || isLeaving}>
            {t('dashboardAuth.signIn')}
          </Button>
        </>
      )}
      <BackLink />
    </form>
  );
};

const describeCodeProblem = (problem: CodeProblem, t: ErrorWords) => {
  switch (problem.kind) {
    case 'wrong_code':
      return t('wrongCode', { count: problem.triesLeft });
    case 'too_many_tries':
      return t('tooManyCodes');
    case 'expired':
      return t('expired');
    case 'failed':
      return t('failed');
  }
};
