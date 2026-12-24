import { EditorTabPage } from '@/features/houses/editor-pages';

const Page = async ({ params }: { readonly params: Promise<{ readonly code: string }> }) => (
  <EditorTabPage code={(await params).code} tab="prices" />
);

export default Page;
