import { createHash } from 'node:crypto';
import type { HashText } from '../application/read-folder.ts';

export const sha256Text: HashText = (text) => createHash('sha256').update(text).digest('hex');
