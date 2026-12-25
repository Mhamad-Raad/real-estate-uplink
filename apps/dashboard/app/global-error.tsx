'use client';

import { DEFAULT_LOCALE, directionOf } from '@uplink/i18n';
import { common } from '@uplink/i18n/messages/ckb/common';
import { useEffect } from 'react';
import { fontVariables } from '@/lib/fonts';
import './globals.css';

// The root layout failed, so nothing it provides (language, theme, fonts) is there. Use the default
// language. This page is in every route's scripts, so it takes only the few words it shows.
const { states, actions } = common;

const GlobalError = ({ error, retry }: { readonly error: unknown; readonly retry: () => void }) => {
  useEffect(() => {
    reportError(error);
  }, [error]);
  return (
    <html
      lang={DEFAULT_LOCALE}
      dir={directionOf(DEFAULT_LOCALE)}
      data-theme="dark"
      className={fontVariables}
    >
      <body>
        <title>{states.errorTitle}</title>
        <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
          <h1 className="text-title-1">{states.errorTitle}</h1>
          <p className="text-body text-text-3">{states.errorBody}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-3 min-h-11 rounded-pill border border-line-strong bg-surface-2 px-5 text-body-strong"
          >
            {actions.retry}
          </button>
        </main>
      </body>
    </html>
  );
};

export default GlobalError;
