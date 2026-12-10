import { focusManager, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
import { ApiClientError } from '@wepaid/core/api/client';

let onUnauthenticated = () => {};
let onNeedsHousehold = () => {};

/** The session registers what to do when any request comes back 401 (signed out elsewhere, expired). */
export function setUnauthenticatedHandler(handler: () => void) {
  onUnauthenticated = handler;
}

/** …and when one comes back 403 `no_household` (removed from the household, or it was left elsewhere). */
export function setNeedsHouseholdHandler(handler: () => void) {
  onNeedsHousehold = handler;
}

const handle = (error: unknown) => {
  if (!(error instanceof ApiClientError)) return;
  if (error.isUnauthenticated) onUnauthenticated();
  else if (error.needsHousehold) onNeedsHousehold();
};

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handle }),
  mutationCache: new MutationCache({ onError: handle }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Retry what might pass next time (no signal, server hiccup), never a 4xx.
      retry: (count, error) => count < 2 && error instanceof ApiClientError && (error.isNetworkError || error.status >= 500),
    },
  },
});

// Refetch stale data when the app comes back to the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
}
