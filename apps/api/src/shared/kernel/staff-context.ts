import type { Actor } from './permissions/roles.ts';

/** Who is acting and from where, passed by the HTTP layer into every staff use case. */
export type StaffContext = {
  readonly actor: Actor;
  readonly ip: string | null;
  readonly requestId: string;
};
