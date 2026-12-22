import { authMetadata, LoginPage } from '@/features/auth';

export const generateMetadata = authMetadata('password');

export default LoginPage;
