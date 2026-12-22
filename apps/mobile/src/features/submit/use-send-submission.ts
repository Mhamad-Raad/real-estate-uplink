import { useCreateSubmission } from '@uplink/api-client';
import type { CreateSubmissionRequest } from '@uplink/contracts';
import { useRouter } from 'expo-router';
import { haptics } from '@/lib/haptics';
import { submitForm } from './form-store';
import { sendErrorOf } from './send-error';

/**
 * Sends the form with a key that stays the same for the same request, so "try again" after a lost
 * answer cannot store the house twice. On success the form is cleared and the reference shown.
 */
export const useSendSubmission = () => {
  const router = useRouter();
  const mutation = useCreateSubmission();
  const send = (request: CreateSubmissionRequest) => {
    mutation.mutate(
      { request, idempotencyKey: submitForm.keyFor(request) },
      {
        onSuccess: ({ reference }) => {
          haptics.success();
          submitForm.reset();
          mutation.reset();
          router.push({ pathname: '/submission/[reference]', params: { reference } });
        },
      },
    );
  };
  return {
    send,
    isSending: mutation.isPending,
    error: mutation.isError ? sendErrorOf(mutation.error) : null,
    clearError: mutation.reset,
  };
};
