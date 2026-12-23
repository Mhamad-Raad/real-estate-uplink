import type { TestProject } from 'vitest/node';
import { startTestDatabase } from '../src/testing.ts';

export default async function setup(project: TestProject) {
  const database = await startTestDatabase();
  project.provide('databaseUrl', database.ownerUrl);
  project.provide('appDatabaseUrl', database.appUrl);
  return database.stop;
}

declare module 'vitest' {
  // Adding to a library's type needs an interface.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  export interface ProvidedContext {
    databaseUrl: string;
    appDatabaseUrl: string;
  }
}
