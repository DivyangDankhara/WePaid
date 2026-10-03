"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js, whose only job is the offline screen of the installed app (public/sw.js).
 * Production only: in development a service worker would keep serving an old page.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((error: unknown) => console.error("service worker registration failed", error));
  }, []);
  return null;
}
