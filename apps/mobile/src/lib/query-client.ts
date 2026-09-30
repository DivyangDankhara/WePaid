import { focusManager, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
import { ApiClientError } from '@wepaid/core/api/client';

let onUnauthenticated = () => {};

/** The session registers what to do when any request comes back 401 (signed out elsewhere, expired). */
export function setUnauthenticatedHandler(handler: () => void) {
  onUnauthenticated = handler;
}

const handle = (error: unknown) => {
  if (error instanceof ApiClientError && error.isUnauthenticated) onUnauthenticated();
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
