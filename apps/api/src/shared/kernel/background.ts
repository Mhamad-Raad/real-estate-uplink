/**
 * Runs work after the answer has gone out, so a slow step (sending an email) cannot show in the
 * answer's timing. The adapter logs a failure; it never reaches the client.
 */
export type Background = {
  readonly run: (name: string, work: () => Promise<void>) => void;
};
