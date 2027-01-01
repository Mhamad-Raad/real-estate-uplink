import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Without this a hook stays mounted after its test, and a late render fails once the page is gone.
afterEach(cleanup);
