import type { ReactNode } from 'react';
import { Shell } from '@/features/shell';
import { requireStaffSession } from '@/lib/server-session';

const Layout = async ({ children }: { readonly children: ReactNode }) => {
  const session = await requireStaffSession();
  return <Shell staff={session?.staff}>{children}</Shell>;
};

export default Layout;
