import type { ReactNode } from 'react';
import { AuthLayout } from '@/features/auth';
import { SampleSignIn } from './sample-sign-in';

const Layout = ({ children }: { readonly children: ReactNode }) => (
  <AuthLayout>
    <SampleSignIn>{children}</SampleSignIn>
  </AuthLayout>
);

export default Layout;
