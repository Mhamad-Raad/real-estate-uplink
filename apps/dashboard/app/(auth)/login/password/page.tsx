import { authMetadata } from '@/features/auth';
import { LoginNewPasswordPage } from '@/features/auth/login-new-password-page';

export const generateMetadata = authMetadata('newPassword');

export default LoginNewPasswordPage;
