import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isLocalDocker } from './demo/check-settings.mjs';
import { createGateway } from './demo/gateway.mjs';
import { lanAddresses } from './demo/lan-address.mjs';

// Runs everything on this computer so that a tour imported in the dashboard can be walked through on
// a phone: docs/DEMO.md. Ctrl+C stops what it started, apart from the containers (`pnpm db:down`).
//   first time:  pnpm demo --name "Full Name" --email you@example.com
//   later:       pnpm demo

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LOGS = join(ROOT, 'node_modules/.cache/uplink-demo');
const API = 'http://127.0.0.1:4000';
const DASHBOARD = 'http://localhost:3000';
const MAIL = 'http://localhost:58025';
const PORTS = { api: 4000, dashboard: 3000, gateway: 4100 };
const START_LIMIT_MS = 120_000;

/** A problem to tell in one line, without a stack. */
class DemoError extends Error {}

const say = (text) => process.stdout.write(`${text}\n`);

const readInput = () => {
  const { values } = parseArgs({
    options: {
      name: { type: 'string' },
      email: { type: 'string' },
      // For a computer on two networks: the address the phone can reach.
      host: { type: 'string' },
      'no-app': { type: 'boolean', default: false },
    },
  });
  if ((values.name === undefined) !== (values.email === undefined)) {
    throw new DemoError('Give both --name and --email, the first time only.');
  }
  return values;
};

/**
 * Stops before anything starts unless every setting the servers will read leads to the local services
 * and Docker runs on this computer. Returns the storage's origin.
 */
const checkSettings = () => {
  const check = join(ROOT, 'scripts/demo/check-settings.mjs');
  const options = { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] };
  const settings = spawnSync(process.execPath, ['--env-file-if-exists=.env', check], options);
  if (settings.status !== 0) throw new DemoError('The demo did not start.');
  // Counts DOCKER_HOST and DOCKER_CONTEXT as well, as the commands of `pnpm db:up` do.
  const format = ['--format', '{{.Endpoints.docker.Host}}'];
  const docker = spawnSync('docker', ['context', 'inspect', ...format], options);
  if (docker.status !== 0) throw new DemoError('Docker did not answer. Install or start it first.');
  if (!isLocalDocker(docker.stdout.trim())) {
    throw new DemoError('Docker is set to another computer. Choose the one here, then try again.');
  }
  return `http://127.0.0.1:${settings.stdout}`;
};

const chooseHost = (wanted) => {
  const found = lanAddresses();
  if (wanted !== undefined && !found.includes(wanted)) {
    throw new DemoError(`--host must be one of: ${found.join(', ') || 'none found'}`);
  }
  const host = wanted ?? found[0];
  if (host === undefined) throw new DemoError('Join a Wi-Fi first: phones need an address here.');
  return host;
};

const assertFree = (name, port, host) =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', () => {
      reject(new DemoError(`Port ${port} (${name}) is taken. Stop what uses it, then try again.`));
    });
    probe.listen(port, host, () => probe.close(resolve));
  });

/** What still runs, as the process ids to stop; a negative one is a whole group. */
const running = new Set();

const track = (child, pid) => {
  if (pid === undefined) return;
  running.add(pid);
  child.once('exit', () => running.delete(pid));
};

const stopAll = () => {
  for (const pid of running) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch (error) {
      // It ended a moment ago; the others still have to stop.
      if (error?.code !== 'ESRCH') throw error;
    }
  }
};

/** Runs one step to its end, with its output on the screen. */
const run = (args, env = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn('pnpm', args, {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, ...env },
    });
    track(child, child.pid);
    child.once('error', reject);
    child.once('exit', (code) => {
      if (code === 0) resolve();
      else reject(new DemoError(`\`pnpm ${args.slice(0, 3).join(' ')}\` failed, see above.`));
    });
  });

/** Starts a server that runs until the demo ends, with its output in a file. */
const start = (name, args, env) => {
  const child = spawn('pnpm', args, {
    cwd: ROOT,
    // A group of its own, so that stopping it also stops what it started.
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  });
  const log = createWriteStream(join(LOGS, `${name}.log`));
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  track(child, child.pid && -child.pid);
  child.once('error', (error) => say(`${name} did not start: ${error.message}`));
  child.once('exit', () => {
    say(`${name} has stopped. Its output: ${log.path}`);
  });
};

const waitFor = async (name, url) => {
  const end = Date.now() + START_LIMIT_MS;
  let last = 'no answer';
  while (Date.now() < end) {
    try {
      const answer = await fetch(url);
      if (answer.ok) return;
      last = `status ${answer.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new DemoError(`${name} did not start (${last}). See ${LOGS}`);
};

const prepareDatabase = async ({ name, email }) => {
  await run(['db:up']);
  await run(['db:migrate']);
  if (name === undefined) return;
  // Before the samples: the first owner can only be made while there is none.
  const owner = ['--name', name, '--email', email];
  await run(['--filter', '@uplink/api', 'bootstrap-owner', ...owner], {
    DASHBOARD_ORIGIN: DASHBOARD,
  });
  await run(['db:seed']);
};

const startServers = async (host, storage) => {
  mkdirSync(LOGS, { recursive: true });
  start('api', ['--filter', '@uplink/api', 'dev'], {
    PORT: String(PORTS.api),
    HOST: '127.0.0.1',
    // The dashboard and the gateway both say which address they were called from.
    TRUST_PROXY: '1',
    DASHBOARD_ORIGIN: DASHBOARD,
    S3_ENDPOINT: storage,
    MEDIA_PUBLIC_ORIGIN: `${storage}/uplink-media-public`,
  });
  const dashboard = ['--filter', '@uplink/dashboard', 'dev', '--hostname', '127.0.0.1'];
  start('dashboard', [...dashboard, '--port', String(PORTS.dashboard)], {
    API_PRIVATE_ORIGIN: API,
  });
  const gateway = createGateway({ host, port: PORTS.gateway, api: API, storage });
  await new Promise((resolve, reject) => {
    gateway.once('error', reject);
    gateway.listen(PORTS.gateway, host, resolve);
  });
  const phones = `http://${host}:${PORTS.gateway}`;
  await waitFor('The API', `${phones}/v1/public/app-config`);
  await waitFor('The dashboard', DASHBOARD);
  return phones;
};

const main = async () => {
  const input = readInput();
  const storage = checkSettings();
  const host = chooseHost(input.host);
  await assertFree('API', PORTS.api, '127.0.0.1');
  await assertFree('dashboard', PORTS.dashboard, '127.0.0.1');
  await assertFree('phones', PORTS.gateway, host);
  await prepareDatabase(input);
  const phones = await startServers(host, storage);
  say(`\nDashboard  ${DASHBOARD}\nEmails     ${MAIL}\nPhones     ${phones}\nLogs       ${LOGS}\n`);
  const app = { EXPO_PUBLIC_API_URL: phones, EXPO_PUBLIC_SHOW_KIT: '1' };
  if (input['no-app']) {
    say(`Build or start the app with EXPO_PUBLIC_API_URL=${phones} EXPO_PUBLIC_SHOW_KIT=1`);
    await new Promise(() => {});
  }
  await run(['dev:mobile'], app);
};

process.once('exit', stopAll);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => process.exit());

try {
  await main();
  process.exit();
} catch (error) {
  process.stderr.write(`${error instanceof DemoError ? error.message : error?.stack}\n`);
  process.exit(1);
}
