import { EditorTabPage } from '@/features/houses';

const Page = async ({ params }: { readonly params: Promise<{ readonly code: string }> }) => (
  <EditorTabPage code={(await params).code} tab="history" />
);

export default Page;
