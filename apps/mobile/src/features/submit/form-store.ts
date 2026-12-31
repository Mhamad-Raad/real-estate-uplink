import { createIdempotencyKey } from '@uplink/api-client';
import type { CreateSubmissionRequest } from '@uplink/contracts';
import { useSyncExternalStore } from 'react';
import { EMPTY_DRAFT, hasDraftData, type SubmissionDraft } from './draft';
import { discardPhotoFiles } from './photos';
import { STEPS, type Step } from './submission-form';

/** The key of one send, kept with the request it was made for. */
type SendKey = { readonly request: string; readonly key: string };

type FormState = {
  readonly draft: SubmissionDraft;
  readonly step: Step;
  /** Steps the owner tried to leave, or the whole form on send: their problems are shown. */
  readonly checked: ReadonlySet<Step>;
  readonly sendKey: SendKey | null;
  /** The server refused the chosen area. True until the owner picks another one. */
  readonly isAreaRefused: boolean;
};

const INITIAL: FormState = {
  draft: EMPTY_DRAFT,
  step: STEPS[0],
  checked: new Set(),
  sendKey: null,
  isAreaRefused: false,
};

/*
 * The form lives in memory, outside the screen, so switching tabs keeps it while the app is open.
 * It is never written to the phone's storage: it holds the owner's name and number.
 */
let state = INITIAL;
const listeners = new Set<() => void>();

const set = (next: FormState) => {
  state = next;
  for (const listener of listeners) listener();
};

export const submitForm = {
  get: () => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  editDraft: (change: Partial<SubmissionDraft>) => {
    const draft = { ...state.draft, ...change };
    set({ ...state, draft, isAreaRefused: state.isAreaRefused && draft.areaId === null });
  },
  /** Back to the house step, to pick another area than the one the server refused. */
  refuseArea: () => {
    set({
      ...state,
      draft: { ...state.draft, areaId: null },
      step: 'house',
      isAreaRefused: true,
    });
  },
  goTo: (step: Step) => {
    set({ ...state, step });
  },
  markChecked: (steps: readonly Step[]) => {
    set({ ...state, checked: new Set([...state.checked, ...steps]) });
  },
  /** After a send or a clear: the form empties and the picked photos leave the phone's cache. */
  reset: () => {
    discardPhotoFiles(state.draft.photos);
    set(INITIAL);
  },
  /**
   * The same request sent again, as after a failed try, keeps its key so the server stores it
   * once. A changed request is a new send and gets a new key.
   */
  keyFor: (request: CreateSubmissionRequest) => {
    const fingerprint = JSON.stringify(request);
    if (state.sendKey?.request === fingerprint) return state.sendKey.key;
    const key = createIdempotencyKey();
    set({ ...state, sendKey: { request: fingerprint, key } });
    return key;
  },
};

export const useSubmitForm = () => useSyncExternalStore(submitForm.subscribe, submitForm.get);

/** For other screens that would throw the form away, such as a language change that restarts. */
export const hasUnsavedSubmission = () => hasDraftData(state.draft);
