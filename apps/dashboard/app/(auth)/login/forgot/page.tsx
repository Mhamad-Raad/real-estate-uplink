import { authMetadata } from '@/features/auth';
import { LoginForgotPage } from '@/features/auth/login-forgot-page';

export const generateMetadata = authMetadata('forgot');

export default LoginForgotPage;
