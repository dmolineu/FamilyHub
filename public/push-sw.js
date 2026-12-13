/* FamilyHub Web Push handler (imported by Workbox generated SW). */
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {
    title: "FamilyHub",
    body: "New family alert",
    url: "/",
    tag: "familyhub",
  };
  try {
    const parsed = event.data.json();
    payload = { ...payload, ...parsed };
  } catch {
    const text = event.data.text();
    if (text) payload.body = text;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || "FamilyHub", {
      body: payload.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag || "familyhub",
      renotify: true,
      data: { url: payload.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            client.focus();
            client.postMessage({ type: "FAMILYHUB_NAVIGATE", url: targetUrl });
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
