import 'server-only';
import { createSampleApi } from '@uplink/api-client/sample';
import { cache } from 'react';
import { privateSampleHouses } from './private-samples';

/**
 * Iteration 1: server renders read the samples too, with no delay, one copy per request. Iteration 2
 * swaps this for the HTTP adapter called with the staff session cookie (PLAN §4).
 */
export const getServerApi = cache(() => createSampleApi({ privateHouses: privateSampleHouses() }));
