'use client';

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './button';
import { LogoGrid } from './logo-grid';

type MessageStateProps = {
  readonly title: string;
  readonly body?: string;
  readonly action?: ReactNode;
};

const MessageState = ({ title, body, action }: MessageStateProps) => (
  <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-12 text-center">
    <LogoGrid size={56} />
    <h2 className="mt-2 text-title-2">{title}</h2>
    {body !== undefined && <p className="text-body text-text-3">{body}</p>}
    {action !== undefined && <div className="mt-2">{action}</div>}
  </div>
);

export const EmptyState = ({ title, body, action }: Partial<MessageStateProps>) => {
  const { t } = useTranslation();
  return (
    <MessageState
      title={title ?? t('states.emptyTitle')}
      body={body ?? t('states.emptyBody')}
      action={action}
    />
  );
};

export const ErrorState = ({ onRetry }: { readonly onRetry: () => void }) => {
  const { t } = useTranslation();
  return (
    <div role="alert">
      <MessageState
        title={t('states.errorTitle')}
        body={t('states.errorBody')}
        action={
          <Button variant="secondary" onClick={onRetry}>
            {t('actions.retry')}
          </Button>
        }
      />
    </div>
  );
};
