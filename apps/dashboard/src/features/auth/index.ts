// What both sign-in steps share. Each step's page is imported from its own module
// (`login-page.tsx`, `login-code-page.tsx`): a route ships the client code of everything its import
// reaches, so one entry for both would put the other step's form in each page.
export { AuthLayout } from './auth-layout';
export { authMetadata } from './auth-metadata';
