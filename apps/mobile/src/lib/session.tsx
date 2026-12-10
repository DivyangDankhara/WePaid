import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiClientError, type ApiMe } from '@wepaid/core/api/client';

import { api, messageFor, tokens } from '@/lib/api';
import { queryClient, setNeedsHouseholdHandler, setUnauthenticatedHandler } from '@/lib/query-client';

/**
 * Where the app should be, decided from GET /me on launch (docs/mobile.md):
 * no token or a 401 → signedOut; no household → onboarding; otherwise ready.
 * No answer at all → offline, which is not the same as signed out.
 */
export type SessionStatus = 'loading' | 'signedOut' | 'onboarding' | 'ready' | 'offline';

type Session = {
  status: SessionStatus;
  me: ApiMe | null;
  /** Why the last check failed, for the offline screen. */
  problem: string | null;
  /** False when the server answered with an error (so it was reachable); true for a network failure. */
  unreachable?: boolean;
  /** Read /me again: after creating or joining a household, or to retry. */
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = use(SessionContext);
  if (!session) throw new Error('useSession must be used inside <SessionProvider>');
  return session;
}

/** The signed-in member's household. Only for screens behind the `ready` guard. */
export function useHousehold() {
  const membership = useSession().me?.membership;
  if (!membership) throw new Error('useHousehold needs a household');
  return membership;
}

/** `unreachable`: offline, or the server failed; the offline screen words it accordingly. */
type State = { status: SessionStatus; me: ApiMe | null; problem: string | null; unreachable?: boolean };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading', me: null, problem: null });

  const signedOut = useCallback(async () => {
    await tokens.set(null);
    queryClient.clear();
    setState({ status: 'signedOut', me: null, problem: null });
  }, []);

  const refresh = useCallback(async () => {
    if (!(await tokens.get())) {
      setState({ status: 'signedOut', me: null, problem: null });
      return;
    }
    try {
      const me = await api.me();
      setState({ status: me.membership ? 'ready' : 'onboarding', me, problem: null });
    } catch (error) {
      if (error instanceof ApiClientError && error.isUnauthenticated) await signedOut();
      // A network failure is "can't reach"; a server error is the server's own message, not a connection problem.
      else
        setState((s) => ({
          status: 'offline',
          me: s.me,
          problem: messageFor(error),
          unreachable: !(error instanceof ApiClientError) || error.isNetworkError,
        }));
    }
  }, [signedOut]);

  useEffect(() => {
    setUnauthenticatedHandler(() => void signedOut());
    // Removed from the household while the app was open: re-read who we are, which lands on onboarding.
    setNeedsHouseholdHandler(() => void refresh());
    void refresh();
  }, [refresh, signedOut]);

  const session = useMemo<Session>(
    () => ({
      ...state,
      refresh,
      async signIn(email, password) {
        await api.auth.signIn({ email, password });
        await refresh();
      },
      async signUp(name, email, password) {
        await api.auth.signUp({ name, email, password });
        await refresh();
      },
      async signOut() {
        // Clears the stored token even when the server can't be reached.
        await api.auth.signOut().catch(() => undefined);
        await signedOut();
      },
    }),
    [state, refresh, signedOut],
  );

  return <SessionContext value={session}>{children}</SessionContext>;
}
