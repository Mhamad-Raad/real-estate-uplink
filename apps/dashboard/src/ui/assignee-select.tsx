'use client';

import { Field } from './field';
import { Select } from './select';

const NOBODY = 'nobody';

type AssigneeSelectProps = {
  readonly label: string;
  /** The word for "no one", in the page's language. */
  readonly nobody: string;
  readonly members: readonly { readonly id: string; readonly name: string }[];
  readonly value: string | null;
  readonly onChange: (memberId: string | null) => void;
};

/** Who a lead or a submission is with. Only active members are offered. */
export const AssigneeSelect = ({
  label,
  nobody,
  members,
  value,
  onChange,
}: AssigneeSelectProps) => (
  <Field label={label}>
    {(control) => (
      <Select
        {...control}
        placeholder={nobody}
        value={value ?? NOBODY}
        options={[
          { value: NOBODY, label: nobody },
          ...members.map(({ id, name }) => ({ value: id, label: name })),
        ]}
        onValueChange={(next) => {
          onChange(next === NOBODY ? null : next);
        }}
      />
    )}
  </Field>
);
