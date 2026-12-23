import type { ReactNode } from 'react';

/** One sign-in step: its title, one line on what to do, and the form. */
export const AuthStep = ({
  title,
  intro,
  children,
}: {
  readonly title: string;
  readonly intro: string;
  readonly children: ReactNode;
}) => (
  <div className="flex flex-col gap-6">
    <div className="flex flex-col gap-2">
      <h1 className="text-title-1">{title}</h1>
      <p className="text-body text-text-3">{intro}</p>
    </div>
    {children}
  </div>
);
