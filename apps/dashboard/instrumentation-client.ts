import { watchHistory } from '@/lib/history-guard';
import { sharePageNonce } from '@/lib/page-nonce';

// Runs in the browser before the page is hydrated, so the listener comes before the router's and
// the nonce is there before anything adds a style sheet.
watchHistory();
sharePageNonce();
