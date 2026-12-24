import { startTestDatabase } from '@uplink/db/testing';
import type { TestProject } from 'vitest/node';

export default async function setup(project: TestProject) {
  const database = await startTestDatabase();
  // The API's tests log in as the API does: a member of the app role, owner of nothing.
  project.provide('databaseUrl', database.appUrl);
  // Only to make a scratch database for a file whose data no other file may touch.
  project.provide('ownerUrl', database.ownerUrl);
  return database.stop;
}

declare module 'vitest' {
  // Adding to a library's type needs an interface.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  export interface ProvidedContext {
    databaseUrl: string;
    ownerUrl: string;
  }
}
