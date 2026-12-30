// Shows a notification on a crew member's phone and opens his jobs when he taps it.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* show the default */ }
  e.waitUntil(self.registration.showNotification(n.title || "Your jobs changed", { body: n.body || "Tap to see them.", icon: "/icon.png", badge: "/icon.png", tag: n.tag, renotify: !!n.tag, data: { path: n.path } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const scope = self.registration.scope;
  // Harrison's notifications say which page to open. The crew's always open their own jobs.
  const path = e.notification.data && e.notification.data.path;
  const url = path && new URL(path, scope).href.startsWith(scope) ? new URL(path, scope).href : scope;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window" })).find((c) => c.url.startsWith(scope));
    if (!open) return self.clients.openWindow(url);
    if (path && open.url !== url) await open.navigate(url).catch(() => {});
    return open.focus();
  })());
});
