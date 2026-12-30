import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Another checkout may already serve these ports: give each run its own with E2E_PORT.
export const PORT = Number(process.env.E2E_PORT ?? 3270);
export const API_PORT = PORT + 1;
export const DASHBOARD = `http://localhost:${String(PORT)}`;
/** The test API's media addresses (`apps/api/tests/e2e/serve.ts`); nothing is loaded from them. */
export const MEDIA_ENV = {
  MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
  S3_ENDPOINT: 'https://storage.example.com',
};
/** Where the test API writes each email it sends, one JSON line each. */
export const MAIL_FILE = join(tmpdir(), `uplink-e2e-mail-${String(PORT)}.jsonl`);
export const OWNER_EMAIL = 'e2e.owner@example.com';
