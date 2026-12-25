import type { ReactNode } from 'react';
import { HouseEditor, houseEditorMetadata } from '@/features/houses/editor-pages';

type Props = { readonly params: Promise<{ readonly code: string }> };

export const generateMetadata = async ({ params }: Props) =>
  houseEditorMetadata((await params).code);

const Layout = async ({ params, children }: Props & { readonly children: ReactNode }) => (
  <HouseEditor code={(await params).code}>{children}</HouseEditor>
);

export default Layout;
