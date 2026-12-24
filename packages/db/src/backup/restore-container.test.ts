import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { DockerCommandError, type DockerOptions } from './docker.ts';
import {
  cleanUpOnSignal,
  createRestoreContainer,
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

describe('removeStaleRestoreContainers', () => {
  it('removes every container with the label, with its volume', () => {
    const docker = fakeDocker((args) => (args[0] === 'ps' ? 'aaa\nbbb\n' : ''));
    expect(removeStaleRestoreContainers(docker.run)).toEqual(['aaa', 'bbb']);
    expect(docker.calls.map((call) => call.args)).toEqual([
      ['ps', '--all', '--quiet', '--filter', `label=${RESTORE_LABEL}`],
      ['rm', '--force', '--volumes', 'aaa'],
      ['rm', '--force', '--volumes', 'bbb'],
    ]);
  });

  it('does nothing when none is left', () => {
    const docker = fakeDocker();
    expect(removeStaleRestoreContainers(docker.run)).toEqual([]);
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
