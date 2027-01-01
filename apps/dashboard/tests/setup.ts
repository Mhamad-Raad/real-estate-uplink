import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Its own limit of a second is too short for a whole screen on a busy machine.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
});
