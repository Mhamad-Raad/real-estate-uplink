import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Another checkout may already serve these ports: give each run its own with E2E_PORT.
export const PORT = Number(process.env.E2E_PORT ?? 3270);
export const API_PORT = PORT + 1;
export const STORAGE_PORT = PORT + 2;
export const DASHBOARD = `http://localhost:${String(PORT)}`;
/** The test API's storage (`apps/api/tests/e2e/storage.ts`), https as in production. */
export const MEDIA_ENV = {
  MEDIA_PUBLIC_ORIGIN: `https://storage.localhost:${String(STORAGE_PORT)}/uplink-media-public`,
  S3_ENDPOINT: `https://127.0.0.1:${String(STORAGE_PORT)}`,
};
/** Where the test API writes each email it sends, one JSON line each. */
export const MAIL_FILE = join(tmpdir(), `uplink-e2e-mail-${String(PORT)}.jsonl`);
export const OWNER_EMAIL = 'e2e.owner@example.com';
