// Beat Room push worker: only shows notifications, no caching.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data && event.data.text() }; }
  event.waitUntil((async () => {
    try {
      if (typeof d.badgeCount === "number" && self.navigator.setAppBadge) {
        d.badgeCount > 0 ? await self.navigator.setAppBadge(d.badgeCount) : await self.navigator.clearAppBadge();
      }
    } catch { /* badging unsupported */ }
    // Always visible: these are user-facing events.
    await self.registration.showNotification(d.title || "Beat Room", {
      body: d.body || "", icon: "/icon-192.png", badge: "/icon-192.png", tag: d.tag, data: { url: d.url || "/" },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of wins) {
      if (new URL(c.url).origin === self.location.origin) {
        c.postMessage({ type: "br-go", url });
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  })());
});
