"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { rememberTimeZone } from "@/interface/web/actions/personal";
import { authClient } from "@/ui/web/lib/auth-client";

/** How long the app may sit in the background before coming back re-fetches what's on screen. */
const STALE_AFTER_MS = 60_000;
/** The session needs renewing at most once a day; asking hourly is plenty. */
const RENEW_EVERY_MS = 60 * 60_000;

/**
 * Makes the installed web app behave like an app:
 * - Keeps you signed in. Asking GET /api/auth/get-session lets the server renew the session *and*
 *   the cookie for another year once a day has passed (pages read the session on the server, where
 *   the cookie cannot be rewritten). Done when the app opens and when it comes back to the front.
 * - Shows fresh numbers after the app has been in the background, since a home-screen app has no
 *   reload button and no pull-to-refresh on iOS.
 * Renders nothing.
 */
export function AppLifecycle() {
  const router = useRouter();

  // Tell the server this device's time zone once per session: without a household, "today" in your
  // own ledger follows it (otherwise it would be India time for everyone).
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone || sessionStorage.getItem("wepaid-zone") === zone) return;
    rememberTimeZone(zone).then(
      () => sessionStorage.setItem("wepaid-zone", zone),
      () => {},
    );
  }, []);

  useEffect(() => {
    let lastRenewal = 0;
    let hiddenAt: number | null = null;

    const renew = async () => {
      if (Date.now() - lastRenewal < RENEW_EVERY_MS) return;
      lastRenewal = Date.now();
      const { data, error } = await authClient.getSession();
      // Signed out elsewhere (another device, a password change): go to sign-in now rather than on the next tap.
      // A failed request (offline) is not a sign-out.
      if (!error && !data) router.replace("/login");
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt !== null && Date.now() - hiddenAt >= STALE_AFTER_MS) router.refresh();
      hiddenAt = null;
      void renew();
    };

    void renew();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);

  return null;
}
