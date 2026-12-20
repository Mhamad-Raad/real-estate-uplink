import type { ReactNode } from 'react';

/** Component names stay in English: the kit is for the team. */
export const Section = ({
  name,
  children,
}: {
  readonly name: string;
  readonly children: ReactNode;
}) => (
  <section aria-label={name} className="flex flex-col gap-4 border-t border-line pt-6">
    <h2 lang="en" className="font-mono text-mono-label text-text-3 uppercase">
      {name}
    </h2>
    {children}
  </section>
);
