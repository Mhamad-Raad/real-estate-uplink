import { authMetadata } from '@/features/auth';
import { LoginTwoFactorPage } from '@/features/auth/login-two-factor-page';

export const generateMetadata = authMetadata('setup');

export default LoginTwoFactorPage;
