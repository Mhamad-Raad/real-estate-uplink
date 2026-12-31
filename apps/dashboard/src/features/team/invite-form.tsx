'use client';

import { useInviteStaff } from '@uplink/api-client';
import {
  inviteStaffRequestSchema,
  type StaffMember,
  type StaffRole,
  staffRoleSchema,
} from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReportChanges } from '@/lib/use-report-changes';
import { writeErrorOf } from '@/lib/write-error';
import { Button, Field, Input, Select, toast, useHoldSheet } from '@/ui';
import { isTaken } from './team-rules';

type Problems = { readonly name?: string; readonly email?: string };

const FIRST_ROLE: StaffRole = 'agent';

const TextField = ({
  label,
  error,
  value,
  onChange,
  ...input
}: {
  readonly label: string;
  readonly error: string | undefined;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly type: 'text' | 'email';
  readonly dir: 'auto' | 'ltr';
  readonly maxLength: number;
}) => (
  <Field label={label} {...(error !== undefined && { error })}>
    {(control) => (
      <Input
        {...control}
        {...input}
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    )}
  </Field>
);

/** Invites a member by name, email and role. New members start active, without two-step yet. */
export const InviteForm = ({
  team,
  onDone,
  onChanged,
}: {
  readonly team: readonly StaffMember[];
  readonly onDone: () => void;
  /** Told whether something typed is not sent yet; must be stable. */
  readonly onChanged: (hasChanges: boolean) => void;
}) => {
  const { t } = useTranslation();
  const invite = useInviteStaff();
  useHoldSheet(invite.isPending);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>(FIRST_ROLE);
  const [problems, setProblems] = useState<Problems>({});
  useReportChanges(name.trim() !== '' || email.trim() !== '' || role !== FIRST_ROLE, onChanged);
  const check = (): Problems => {
    const parsed = inviteStaffRequestSchema.safeParse({
      name: name.trim(),
      email: email.trim(),
      role,
    });
    const paths = new Set(parsed.error?.issues.map(({ path }) => path[0]) ?? []);
    return {
      ...(paths.has('name') && { name: t('dashboardTeam.nameNeeded') }),
      ...(paths.has('email') && { email: t('dashboardTeam.emailNeeded') }),
      ...(!paths.has('email') && isTaken(team, email) && { email: t('dashboardTeam.emailTaken') }),
    };
  };
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const found = check();
        setProblems(found);
        if (found.name !== undefined || found.email !== undefined) return;
        const request = { name: name.trim(), email: email.trim(), role };
        invite.mutate(request, {
          onSuccess: () => {
            toast.success(t('dashboardTeam.invited', { email: request.email }));
            onDone();
          },
          onError: (error) => {
            toast.error(
              t(
                writeErrorOf(error) === 'invalid'
                  ? 'dashboardTeam.emailTaken'
                  : 'dashboardTeam.failed',
              ),
            );
          },
        });
      }}
    >
      <p className="text-body text-text-2">{t('dashboardTeam.inviteHint')}</p>
      <TextField
        label={t('dashboardTeam.name')}
        error={problems.name}
        type="text"
        dir="auto"
        maxLength={100}
        value={name}
        onChange={setName}
      />
      <TextField
        label={t('dashboardTeam.email')}
        error={problems.email}
        type="email"
        dir="ltr"
        maxLength={254}
        value={email}
        onChange={setEmail}
      />
      <Field label={t('dashboardTeam.role')}>
        {(control) => (
          <Select<StaffRole>
            {...control}
            placeholder={t(`dashboardTeam.roles.${role}`)}
            value={role}
            options={staffRoleSchema.options.map((option) => ({
              value: option,
              label: t(`dashboardTeam.roles.${option}`),
            }))}
            onValueChange={setRole}
          />
        )}
      </Field>
      <Button type="submit" isLoading={invite.isPending} className="self-start">
        {t('dashboardTeam.sendInvite')}
      </Button>
    </form>
  );
};
