import { describeError, type ErrorDescription } from '../../../shared/kernel/describe-error.ts';
import { withTimeout } from '../../../shared/kernel/with-timeout.ts';

/** Something the API needs before it can serve traffic, such as the database. */
export type ReadinessProbe = {
  readonly component: string;
  readonly check: () => Promise<void>;
};

export type ComponentReadiness =
  | { readonly component: string; readonly ok: true }
  | { readonly component: string; readonly ok: false; readonly error: ErrorDescription };

export type Readiness = {
  readonly ready: boolean;
  readonly components: readonly ComponentReadiness[];
};

const probe = async (
  { component, check }: ReadinessProbe,
  timeoutMs: number,
): Promise<ComponentReadiness> => {
  try {
    await withTimeout(check, timeoutMs);
    return { component, ok: true };
  } catch (error) {
    return { component, ok: false, error: describeError(error) };
  }
};

/** Asks every probe at once; ready only when all answer in time. */
export const createCheckReadiness =
  (probes: readonly ReadinessProbe[], timeoutMs: number) => async (): Promise<Readiness> => {
    const components = await Promise.all(probes.map((item) => probe(item, timeoutMs)));
    return { ready: components.every((item) => item.ok), components };
  };

export type CheckReadiness = ReturnType<typeof createCheckReadiness>;
