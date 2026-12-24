import { DockerCommandError, type DockerRun } from './docker.ts';

/** Every throwaway restore container carries this label, so a leftover one can be found. */
export const RESTORE_LABEL = 'uplink.restore-test=1';

export type RestoreContainerSpec = {
  readonly name: string;
  readonly image: string;
  readonly network: string;
  /** Passed by name only (`-e NAME`), with the values in the docker command's own environment. */
  readonly secretEnv: Readonly<Record<string, string>>;
  readonly env: Readonly<Record<string, string>>;
  readonly script: string;
};

/**
 * Removes restore containers a run left behind, for example when the computer slept or the
 * process was killed hard. Only one restore test runs at a time. Returns the removed ids.
 */
export const removeStaleRestoreContainers = (run: DockerRun): readonly string[] => {
  const ids = run(['ps', '--all', '--quiet', '--filter', `label=${RESTORE_LABEL}`])
    .split('\n')
    .map((id) => id.trim())
    .filter((id) => id !== '');
  for (const id of ids) run(['rm', '--force', '--volumes', id]);
  return ids;
};

/** Creates the restore container, not started yet, so it can be removed by id whatever happens. */
export const createRestoreContainer = (run: DockerRun, spec: RestoreContainerSpec): string => {
  const plain = Object.entries(spec.env).flatMap(([name, value]) => ['-e', `${name}=${value}`]);
  const secret = Object.keys(spec.secretEnv).flatMap((name) => ['-e', name]);
  const id = run(
    [
      ...['create', '--name', spec.name, '--label', RESTORE_LABEL, '--user', 'postgres'],
      ...['--network', spec.network, ...secret, ...plain],
      ...['--entrypoint', '/bin/sh', spec.image, '-c', spec.script],
    ],
    { env: spec.secretEnv },
  ).trim();
  if (id === '') throw new DockerCommandError('docker create', 'printed no container id');
  return id;
};

/**
 * Removes the container and its volume. A failure here is only logged, so it never hides the
 * error that ended the test; the line says how to remove it by hand.
 */
export const removeRestoreContainer = (run: DockerRun, id: string, log: (line: string) => void) => {
  try {
    run(['rm', '--force', '--volumes', id]);
    log(`Removed the restore container ${id.slice(0, 12)} and its volume.`);
  } catch (error) {
    if (!(error instanceof DockerCommandError)) throw error;
    log(`Could not remove the restore container: run \`docker rm -f -v ${id}\`. ${error.message}`);
  }
};

/** The part of `process` that signal handling needs. */
export type SignalSource = {
  once(event: 'SIGINT' | 'SIGTERM', listener: () => void): unknown;
  off(event: 'SIGINT' | 'SIGTERM', listener: () => void): unknown;
};

const SIGNALS = [
  ['SIGINT', 130],
  ['SIGTERM', 143],
] as const;

/**
 * On Ctrl-C or a stop signal, runs `cleanup`, then exits with the usual code. Returns a function
 * that stops listening.
 */
export const cleanUpOnSignal = (
  source: SignalSource,
  cleanup: () => void,
  exit: (code: number) => void,
): (() => void) => {
  const listeners = SIGNALS.map(([signal, code]) => {
    const listener = () => {
      cleanup();
      exit(code);
    };
    source.once(signal, listener);
    return [signal, listener] as const;
  });
  return () => {
    for (const [signal, listener] of listeners) source.off(signal, listener);
  };
};
