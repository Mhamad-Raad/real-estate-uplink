'use client';

import { useForgetAnswers } from '@uplink/api-client';
import { useEffect } from 'react';

/**
 * On every sign-in page: a redirect can bring a member here without loading the document again, and
 * the next one to sign in must not find the answers this one got (owners' names and phones).
 */
export const ForgetLastMember = () => {
  const forget = useForgetAnswers();
  useEffect(forget, [forget]);
  return null;
};
