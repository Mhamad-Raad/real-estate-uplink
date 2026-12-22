import { TourEditorPage, tourEditorMetadata } from '@/features/tours';

type Props = { readonly params: Promise<{ readonly code: string }> };

export const generateMetadata = async ({ params }: Props) =>
  tourEditorMetadata((await params).code);

const Page = async ({ params }: Props) => <TourEditorPage code={(await params).code} />;

export default Page;
