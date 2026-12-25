import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { DockerCommandError, type DockerOptions } from './docker.ts';
import {
  cleanUpOnSignal,
  createRestoreContainer,
  isStale,
  removeRestoreContainer,
  removeStaleRestoreContainers,
  RESTORE_LABEL,
} from './restore-container.ts';

type Call = { readonly args: readonly string[]; readonly options: DockerOptions | undefined };

/** A fake docker that records calls and answers from `answer`. */
const fakeDocker = (answer: (args: readonly string[]) => string = () => '') => {
  const calls: Call[] = [];
  const run = (args: readonly string[], options?: DockerOptions) => {
    calls.push({ args, options });
    return answer(args);
  };
  return { run, calls };
};

describe('isStale', () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const hour = 3_600_000;

  it('leaves a running container that another run may still use', () => {
    expect(isStale({ running: true, created: new Date('2026-12-24T11:30:00Z') }, now, hour)).toBe(
      false,
    );
  });

  it('takes a stopped container', () => {
    expect(isStale({ running: false, created: now }, now, hour)).toBe(true);
  });

  it('takes a running container older than the longest run', () => {
    expect(isStale({ running: true, created: new Date('2026-12-24T10:59:00Z') }, now, hour)).toBe(
      true,
    );
  });
});

describe('removeStaleRestoreContainers', () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const states: Readonly<Record<string, string>> = {
    stopped: 'false 2026-12-24T11:59:00Z',
    busy: 'true 2026-12-24T11:59:00Z',
    hung: 'true 2026-12-24T09:00:00Z',
  };
  const answer = (args: readonly string[]) => {
    if (args[0] === 'ps') return 'stopped\nbusy\nhung\n';
    if (args[0] === 'inspect') return states[args.at(-1) ?? ''] ?? '';
    return '';
  };

  it('removes stopped and hung labelled containers, with their volumes, and leaves busy ones', () => {
    const docker = fakeDocker(answer);
    expect(removeStaleRestoreContainers(docker.run, now, 3_600_000)).toEqual(['stopped', 'hung']);
    expect(docker.calls.map((call) => call.args).filter((args) => args[0] !== 'inspect')).toEqual([
      ['ps', '--all', '--quiet', '--filter', `label=${RESTORE_LABEL}`],
      ['rm', '--force', '--volumes', 'stopped'],
      ['rm', '--force', '--volumes', 'hung'],
    ]);
  });

  it('does nothing when none is left', () => {
    const docker = fakeDocker();
    expect(removeStaleRestoreContainers(docker.run, now, 3_600_000)).toEqual([]);
    expect(docker.calls).toHaveLength(1);
  });
});

describe('createRestoreContainer', () => {
  const spec = {
    name: 'uplink-restore-test-1234',
    image: 'sha256:abc',
    network: 'uplink-local_default',
    secretEnv: { PGBACKREST_REPO1_CIPHER_PASS: 'secret-pass' },
    env: { RESTORE_SET: '20261224-010000F' },
    script: 'pgbackrest restore',
  };

  it('labels the container and keeps secret values out of the arguments', () => {
    const docker = fakeDocker(() => 'new-id\n');
    expect(createRestoreContainer(docker.run, spec)).toBe('new-id');
    const [call] = docker.calls;
    expect(call?.args).toEqual(expect.arrayContaining(['create', '--label', RESTORE_LABEL]));
    expect(call?.args).toEqual(
      expect.arrayContaining([
        '-e',
        'PGBACKREST_REPO1_CIPHER_PASS',
        'RESTORE_SET=20261224-010000F',
      ]),
    );
    expect(call?.args.join(' ')).not.toContain('secret-pass');
    expect(call?.options?.env).toEqual({ PGBACKREST_REPO1_CIPHER_PASS: 'secret-pass' });
  });

  it('does not start it, so the caller can clean up by id first', () => {
    const docker = fakeDocker(() => 'new-id');
    createRestoreContainer(docker.run, spec);
    expect(docker.calls.map((call) => call.args[0])).toEqual(['create']);
  });

  it('refuses an empty id', () => {
    expect(() => createRestoreContainer(fakeDocker().run, spec)).toThrow(DockerCommandError);
  });
});

describe('removeRestoreContainer', () => {
  it('logs the removal', () => {
    const log = vi.fn();
    removeRestoreContainer(fakeDocker().run, 'abcdef0123456789', log);
    expect(log).toHaveBeenCalledWith('Removed the restore container abcdef012345 and its volume.');
  });

  it('only logs a docker failure, with the command to run by hand', () => {
    const log = vi.fn();
    const failing = () => {
      throw new DockerCommandError('docker rm', 'daemon gone');
    };
    expect(() => {
      removeRestoreContainer(failing, 'abc', log);
    }).not.toThrow();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('docker rm -f -v abc'));
  });

  it('passes on other errors', () => {
    const failing = () => {
      throw new TypeError('bug');
    };
    expect(() => {
      removeRestoreContainer(failing, 'abc', vi.fn());
    }).toThrow(TypeError);
  });
});

describe('cleanUpOnSignal', () => {
  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const)('cleans up and exits on %s', (signal, code) => {
    const source = new EventEmitter();
    const cleanup = vi.fn();
    const exit = vi.fn();
    cleanUpOnSignal(source, cleanup, exit);
    source.emit(signal);
    expect(cleanup).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledWith(code);
  });

  it('stops listening when told', () => {
    const source = new EventEmitter();
    const cleanup = vi.fn();
    const stop = cleanUpOnSignal(source, cleanup, vi.fn());
    stop();
    source.emit('SIGINT');
    source.emit('SIGTERM');
    expect(cleanup).not.toHaveBeenCalled();
    expect(source.listenerCount('SIGINT') + source.listenerCount('SIGTERM')).toBe(0);
  });
});
