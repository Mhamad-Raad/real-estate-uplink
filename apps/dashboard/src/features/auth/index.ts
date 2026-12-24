// What the sign-in pages share. Each page is imported from its own module (`login-page.tsx`,
// `login-code-page.tsx`, `login-two-factor-page.tsx`, …): a route ships the client code of
// everything its import reaches, so one entry for all would put every step's form in each page.
export { AuthLayout } from './auth-layout';
export { authMetadata } from './auth-metadata';
