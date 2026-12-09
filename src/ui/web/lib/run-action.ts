import { toast } from "sonner";
import { isActionRedirect } from "@/ui/web/components/app/action-redirect";

/** What a form shows when a save never reached the server, or the server failed on it. */
export const SAVE_FAILED = "Couldn't save: check your connection and try again. What you typed is still here.";

type Failure = { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

/**
 * Call a server action from a form. A dropped connection, a timeout or a server crash rejects the
 * action's promise, which a plain `await` would turn into an unhandled error and a form that looks
 * as if nothing happened (or as if it saved). Here it becomes an ordinary failed result, so the
 * form shows it like any other error, and a toast says so in case the message is off-screen.
 */
export async function runAction<T extends { ok: boolean }>(call: () => Promise<T>): Promise<T | Failure> {
  try {
    return await call();
  } catch (error) {
    // A server action that redirects on success "throws" the redirect: let Next handle it.
    if (isActionRedirect(error)) throw error;
    console.error("action failed", error);
    toast.error(SAVE_FAILED);
    return { ok: false, error: SAVE_FAILED };
  }
}
