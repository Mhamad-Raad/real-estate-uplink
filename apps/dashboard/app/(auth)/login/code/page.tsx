import { authMetadata, LoginCodePage } from '@/features/auth';

export const generateMetadata = authMetadata('code');

export default LoginCodePage;
