import { argon2, randomBytes, timingSafeEqual, type Argon2Parameters } from 'node:crypto';
import { promisify } from 'node:util';

const deriveNow = promisify(argon2);

// Each hash takes 19 MiB and a libuv thread. Too many sign-ins at once would fill the thread
// pool (4 threads unless UV_THREADPOOL_SIZE says more) and stall file and DNS work, so at most
// this many run together; the rest wait their turn.
const MAX_AT_ONCE = 2;
let running = 0;
const waiting: (() => void)[] = [];

// A finished hash hands its slot straight to the next one waiting.
const acquire = async () => {
  if (running < MAX_AT_ONCE) {
    running += 1;
    return;
  }
  await new Promise<void>((resolve) => {
    waiting.push(resolve);
  });
};

const release = () => {
  const next = waiting.shift();
  if (next === undefined) running -= 1;
  else next();
};

const derive = async (...args: Parameters<typeof deriveNow>) => {
  await acquire();
  try {
    return await deriveNow(...args);
  } finally {
    release();
  }
};

// OWASP's Argon2id settings: 19 MiB, 2 passes, 1 lane. About 30 ms here.
const MEMORY_KIB = 19_456;
const PASSES = 2;
const PARALLELISM = 1;
const TAG_BYTES = 32;
const SALT_BYTES = 16;

// PHC string format, so the settings travel with the hash and can be raised later.
const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

const run = (
  password: string,
  salt: Buffer,
  memory: number,
  passes: number,
  parallelism: number,
) => {
  const parameters: Argon2Parameters = {
    message: password,
    nonce: salt,
    memory,
    passes,
    parallelism,
    tagLength: TAG_BYTES,
  };
  return derive('argon2id', parameters);
};

const unpadded = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '');

/** Argon2id from Node itself (PLAN §10), so no native package is needed. */
export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(SALT_BYTES);
  const hash = await run(password, salt, MEMORY_KIB, PASSES, PARALLELISM);
  return `$argon2id$v=19$m=${MEMORY_KIB},t=${PASSES},p=${PARALLELISM}$${unpadded(salt)}$${unpadded(hash)}`;
};

/** False for a wrong password and for anything that is not one of our hashes. */
export const verifyPassword = async (input: {
  readonly hash: string;
  readonly password: string;
}): Promise<boolean> => {
  const match = PHC.exec(input.hash);
  if (match === null) return false;
  const [, memory, passes, parallelism, salt, expected] = match;
  const want = Buffer.from(expected ?? '', 'base64');
  const got = await run(
    input.password,
    Buffer.from(salt ?? '', 'base64'),
    Number(memory),
    Number(passes),
    Number(parallelism),
  );
  return want.length === got.length && timingSafeEqual(want, got);
};
