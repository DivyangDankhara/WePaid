import { useSyncExternalStore } from "react";
import { todayISO } from "@wepaid/core/domain/dates";

const noSubscription = () => () => {};
const deviceToday = () => todayISO();
const serverToday = () => undefined;

/**
 * This device's date ("YYYY-MM-DD"), for a date picker's `max`. Undefined while server-rendering:
 * the server's calendar can be a day behind the person's (Vercel runs in UTC), and a `max` of
 * yesterday rendered there would stay on the input after hydration, making today unpickable.
 */
export function useToday(): string | undefined {
  return useSyncExternalStore(noSubscription, deviceToday, serverToday);
}
