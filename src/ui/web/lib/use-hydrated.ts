import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/**
 * False in the server render and until React has hydrated, true after. Forms whose submit is handled
 * in JavaScript keep their submit button disabled until then: before hydration a click (or Enter)
 * would be a native submit that the page cannot handle.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}
