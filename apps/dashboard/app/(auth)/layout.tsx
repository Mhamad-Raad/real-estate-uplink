import type { ReactNode } from 'react';
import { AuthLayout } from '@/features/auth';

const Layout = ({ children }: { readonly children: ReactNode }) => (
  <AuthLayout>{children}</AuthLayout>
);

export default Layout;
