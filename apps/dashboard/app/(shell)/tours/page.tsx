import { ComingSoon } from '@/features/shell';
import { pageTitle } from '../page-title';

export const generateMetadata = pageTitle('tours');

const Page = () => <ComingSoon section="tours" />;

export default Page;
