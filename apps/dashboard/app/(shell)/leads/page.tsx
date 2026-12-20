import { ComingSoon } from '@/features/shell';
import { pageTitle } from '../page-title';

export const generateMetadata = pageTitle('leads');

const Page = () => <ComingSoon section="leads" />;

export default Page;
