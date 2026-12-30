import { watchHistory } from '@/lib/history-guard';

// Runs in the browser before the page is hydrated, so this listener comes before the router's.
watchHistory();
