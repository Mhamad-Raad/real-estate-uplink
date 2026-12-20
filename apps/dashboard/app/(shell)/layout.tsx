import type { ReactNode } from 'react';
import { Shell } from '@/features/shell';

const Layout = ({ children }: { readonly children: ReactNode }) => <Shell>{children}</Shell>;

export default Layout;
