import { authMetadata } from '@/features/auth';
import { LoginCodePage } from '@/features/auth/login-code-page';

export const generateMetadata = authMetadata('code');

export default LoginCodePage;
