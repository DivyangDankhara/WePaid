// WePaid's service worker. One job: an offline screen for the installed app. Pages, data and the API
// always come from the network (money must never be shown stale); only when a page can't be reached
// at all does the app show /offline.html instead of the browser's error page.
const CACHE = "wepaid-offline-v4";
const OFFLINE_URL = "/offline.html"; // self-contained: its styles and logo are inline

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(OFFLINE_URL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      // Start the page request while this worker boots, so it adds no delay to opening the app.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  // Only page navigations; everything else (data, API, assets) goes to the network as usual.
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        const res = (await event.preloadResponse) ?? (await fetch(event.request));
        // A proxy in front of WePaid answering 502/503/504 means the app itself is down or restarting:
        // the offline screen, not a raw gateway page. The app's own 404s and 500s still show.
        if (res.status >= 502 && res.status <= 504) return (await caches.match(OFFLINE_URL)) ?? res;
        return res;
      } catch {
        return (await caches.match(OFFLINE_URL)) ?? Response.error();
      }
    })(),
  );
});
