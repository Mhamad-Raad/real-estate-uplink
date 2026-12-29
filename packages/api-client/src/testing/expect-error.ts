import type { ApiErrorCode } from '@uplink/contracts';
import { expect } from 'vitest';
import { isUplinkApiError, type UplinkApiError } from '../errors.ts';

/** The error a call failed with; fails the test when it resolved or threw something else. */
export const failureOf = async (call: Promise<unknown>): Promise<UplinkApiError> => {
  try {
    await call;
  } catch (error) {
    if (isUplinkApiError(error)) return error;
    throw error;
  }
  throw new Error('Expected the call to fail');
};

export const expectFailure = async (call: Promise<unknown>, code: ApiErrorCode) => {
  const error = await failureOf(call);
  expect(error.code).toBe(code);
  return error;
};
