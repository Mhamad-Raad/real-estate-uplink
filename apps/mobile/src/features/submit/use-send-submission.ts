import { useCreateSubmission } from '@uplink/api-client';
import type { CreateSubmissionRequest } from '@uplink/contracts';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { haptics } from '@/lib/haptics';
import type { SubmissionDraft } from './draft';
import { submitForm } from './form-store';
import { isPlaceRefusal } from './place-refusal';
import { sendErrorOf } from '@/lib/send-error';

/**
 * Sends the form with a key that stays the same for the same request, so "try again" after a lost
 * answer cannot store the house twice. On success the form is cleared and the reference shown. An error
 * is about the form that was sent, so it goes away with the first change.
 */
export const useSendSubmission = (draft: SubmissionDraft) => {
  const router = useRouter();
  const mutation = useCreateSubmission();
  const [sentDraft, setSentDraft] = useState<SubmissionDraft | null>(null);
  const send = (request: CreateSubmissionRequest) => {
    setSentDraft(draft);
    mutation.mutate(
      { request, idempotencyKey: submitForm.keyFor(request) },
      {
        onSuccess: ({ reference }) => {
          haptics.success();
          submitForm.reset();
          mutation.reset();
          router.push({ pathname: '/submission/[reference]', params: { reference } });
        },
        onError: (error) => {
          // The server refused the area (gone, archived, or its city not on offer): the owner
          // picks another one.
          if (isPlaceRefusal(error)) submitForm.refuseArea();
        },
      },
    );
  };
  return {
    send,
    isSending: mutation.isPending,
    error: mutation.isError && sentDraft === draft ? sendErrorOf(mutation.error) : null,
  };
};
