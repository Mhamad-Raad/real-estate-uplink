/** One plain email. Words are already in the reader's language. */
export type MailMessage = {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
};

/** Sends email. The SMTP adapter is the only one; tests collect messages in memory. */
export type Mailer = {
  readonly send: (message: MailMessage) => Promise<void>;
};
