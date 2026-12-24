import { spawnSync } from 'node:child_process';

/** A `docker` command that exited with an error. Holds what it printed on stderr. */
export class DockerCommandError extends Error {
  constructor(command: string, stderr: string) {
    super(`docker ${command} failed${stderr === '' ? '' : `:\n${stderr}`}`);
    this.name = 'DockerCommandError';
  }
}

/** Runs `docker` with these arguments (and text on stdin) and returns what it printed. */
export const docker = (args: readonly string[], input?: string): string => {
  const result = spawnSync('docker', args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...(input === undefined ? {} : { input }),
  });
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) {
    throw new DockerCommandError(args.slice(0, 2).join(' '), result.stderr.trim());
  }
  return result.stdout;
};

/** Who psql connects as, over the container's own socket. */
export type DatabaseLogin = { readonly user: string; readonly database: string };

/**
 * Runs SQL with psql inside a Postgres container, over its socket, and returns the rows it
 * printed: unaligned, no headers, columns split by `|`. Stops at the first error.
 */
export const psql = (
  container: string,
  { user, database }: DatabaseLogin,
  sql: string,
  variables: Readonly<Record<string, string>> = {},
): string => {
  const settings = Object.entries(variables).flatMap(([name, value]) => ['-v', `${name}=${value}`]);
  return docker(
    [
      ...['exec', '-i', '-u', 'postgres', container, 'psql', '-X', '-q', '-A', '-t'],
      ...['-v', 'ON_ERROR_STOP=1', ...settings, '-U', user, '-d', database],
    ],
    sql,
  ).trim();
};

/** The parts of a running container that a copy of it needs. */
export type ContainerInfo = {
  readonly id: string;
  readonly image: string;
  readonly network: string;
  readonly env: ReadonlyMap<string, string>;
};

const isStringArray = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

export const inspectContainer = (id: string): ContainerInfo => {
  const read = (format: string) => docker(['inspect', '--format', format, id]).trim();
  const env: unknown = JSON.parse(read('{{json .Config.Env}}'));
  if (!isStringArray(env)) throw new DockerCommandError('inspect', 'unexpected env format');
  const network = read('{{range $name, $_ := .NetworkSettings.Networks}}{{$name}} {{end}}')
    .split(' ')
    .at(0);
  if (network === undefined || network === '') {
    throw new DockerCommandError('inspect', `container ${id} is on no network`);
  }
  const pairs = env.map((entry): [string, string] => {
    const split = entry.indexOf('=');
    return split < 0 ? [entry, ''] : [entry.slice(0, split), entry.slice(split + 1)];
  });
  return { id, image: read('{{.Image}}'), network, env: new Map(pairs) };
};

export const isRunning = (id: string) =>
  docker(['inspect', '--format', '{{.State.Running}}', id]).trim() === 'true';
