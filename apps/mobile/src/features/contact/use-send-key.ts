import { createIdempotencyKey } from '@uplink/api-client';
import { useState } from 'react';

const keyFor = (answers: string) => ({ answers, key: createIdempotencyKey() });

/**
 * One idempotency key per form send: the same answers keep the key, so "try again" after a lost
 * answer is stored once. Changed answers are a new send and get a new key.
 */
export const useSendKey = (answers: string) => {
  const [current, setCurrent] = useState(() => keyFor(answers));
  if (current.answers === answers) return current.key;
  const next = keyFor(answers);
  setCurrent(next);
  return next.key;
};
