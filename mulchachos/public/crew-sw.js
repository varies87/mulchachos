// Shows a notification on a crew member's phone and opens his jobs when he taps it.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* show the default */ }
  e.waitUntil(self.registration.showNotification(n.title || "Your jobs changed", { body: n.body || "Tap to see them.", icon: "/icon.png", badge: "/icon.png", tag: n.tag, renotify: !!n.tag }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = self.registration.scope;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window" })).find((c) => c.url.startsWith(url));
    return open ? open.focus() : self.clients.openWindow(url);
  })());
});
