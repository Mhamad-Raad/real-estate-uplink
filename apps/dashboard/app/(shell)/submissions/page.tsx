import { ComingSoon } from '@/features/shell';
import { pageTitle } from '../page-title';

export const generateMetadata = pageTitle('submissions');

const Page = () => <ComingSoon section="submissions" />;

export default Page;
