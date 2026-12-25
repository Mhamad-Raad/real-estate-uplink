import { authMetadata } from '@/features/auth';
import { LoginPage } from '@/features/auth/login-page';

export const generateMetadata = authMetadata('password');

export default LoginPage;
