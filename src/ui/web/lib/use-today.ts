import { useSyncExternalStore } from "react";
import { todayISO } from "@wepaid/core/domain/dates";

const noSubscription = () => () => {};
const serverToday = () => undefined;

/**
 * Today ("YYYY-MM-DD") for a date picker's `max`: in `timeZone` when given (a household's, so its
 * forms agree with its server-side checks), else this device's. Undefined while server-rendering:
 * the server's calendar can be a day behind the person's (Vercel runs in UTC), and a `max` of
 * yesterday rendered there would stay on the input after hydration, making today unpickable.
 */
export function useToday(timeZone?: string): string | undefined {
  return useSyncExternalStore(noSubscription, () => todayISO(new Date(), timeZone), serverToday);
}
