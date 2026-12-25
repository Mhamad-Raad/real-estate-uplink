'use client';

import { useTranslation } from 'react-i18next';
import { Button } from './button';

type LoadMoreProps = {
  /** The list's query; nothing shows when it has no further page. */
  readonly list: {
    readonly hasNextPage: boolean;
    readonly isFetchingNextPage: boolean;
    readonly isFetchNextPageError: boolean;
    readonly fetchNextPage: () => Promise<unknown>;
  };
  readonly label: string;
};

/** The button under a list that adds its next page, and says so when that did not work. */
export const LoadMore = ({ list, label }: LoadMoreProps) => {
  const { t } = useTranslation();
  if (!list.hasNextPage) return null;
  return (
    <div className="flex flex-col items-center gap-2">
      {list.isFetchNextPageError && (
        <p role="alert" className="text-caption text-danger">
          {t('states.errorTitle')}
        </p>
      )}
      <Button
        variant="secondary"
        isLoading={list.isFetchingNextPage}
        onClick={() => void list.fetchNextPage()}
      >
        {label}
      </Button>
    </div>
  );
};
